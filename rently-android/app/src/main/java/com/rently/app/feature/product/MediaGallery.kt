package com.rently.app.feature.product

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Cached
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.network.MediaDto

sealed interface GalleryPage {
    data class Image(val media: MediaDto) : GalleryPage
    data class Video(val media: MediaDto) : GalleryPage
    data class Spin(val frames: List<MediaDto>) : GalleryPage
}

/** Photos first, then the 360° spin (if captured), then videos (owner clips and rendered showcases). */
fun galleryPages(media: List<MediaDto>): List<GalleryPage> {
    val sorted = media.sortedBy { it.displayOrder }
    val images = sorted.filter { it.mediaType == "image" }.map { GalleryPage.Image(it) }
    val spin = sorted.filter { it.mediaType == "spin360_frame" }.takeIf { it.size >= 3 }?.let { listOf(GalleryPage.Spin(it)) }.orEmpty()
    val videos = sorted.filter { it.mediaType == "video" }.map { GalleryPage.Video(it) }
    return images + spin + videos
}

@Composable
fun MediaGallery(media: List<MediaDto>, resolveUrl: (String?) -> String?, modifier: Modifier = Modifier) {
    val pages = remember(media) { galleryPages(media) }
    if (pages.isEmpty()) {
        NetImage(null, null, modifier.fillMaxWidth().aspectRatio(4f / 3f))
        return
    }
    val pager = rememberPagerState { pages.size }
    var zoomUrl by remember { mutableStateOf<String?>(null) }
    Box(modifier.fillMaxWidth().aspectRatio(4f / 3f).testTag("media_gallery")) {
        HorizontalPager(pager, modifier = Modifier.fillMaxSize(), key = { it }) { index ->
            when (val page = pages[index]) {
                is GalleryPage.Image -> NetImage(
                    page.media.mediaUrl,
                    contentDescription = page.media.caption ?: "Photo ${index + 1} of ${pages.size}",
                    modifier = Modifier.fillMaxSize().clickable { zoomUrl = page.media.mediaUrl },
                )
                is GalleryPage.Spin -> SpinViewer(page.frames, Modifier.fillMaxSize())
                is GalleryPage.Video -> VideoPlayer(
                    url = resolveUrl(page.media.mediaUrl).orEmpty(),
                    playing = pager.currentPage == index,
                    modifier = Modifier.fillMaxSize(),
                )
            }
        }
        if (pages.size > 1) {
            Surface(
                shape = CircleShape,
                color = Color.Black.copy(alpha = 0.55f),
                contentColor = Color.White,
                modifier = Modifier.align(Alignment.BottomEnd).padding(12.dp),
            ) {
                Text("${pager.currentPage + 1} / ${pages.size}", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
            }
        }
    }
    zoomUrl?.let { url -> com.rently.app.core.designsystem.ZoomImageDialog(url) { zoomUrl = null } }
}

/** Drag horizontally to rotate through the captured 360° frames. */
@Composable
fun SpinViewer(frames: List<MediaDto>, modifier: Modifier = Modifier) {
    var index by remember { mutableIntStateOf(0) }
    var accumulated by remember { mutableFloatStateOf(0f) }
    Box(
        modifier
            .background(MaterialTheme.colorScheme.surfaceContainerHigh)
            .pointerInput(frames.size) {
                detectHorizontalDragGestures { _, dx ->
                    accumulated += dx
                    val step = 18f
                    while (accumulated > step) { index = (index - 1 + frames.size) % frames.size; accumulated -= step }
                    while (accumulated < -step) { index = (index + 1) % frames.size; accumulated += step }
                }
            }
            .semantics { contentDescription = "360 degree view. Drag left or right to rotate." },
    ) {
        // Keep every frame composed so they are cached and rotation is instant.
        frames.forEachIndexed { i, frame ->
            NetImage(
                frame.mediaUrl,
                contentDescription = null,
                modifier = Modifier.fillMaxSize().graphicsLayer { alpha = if (i == index) 1f else 0f },
                contentScale = ContentScale.Fit,
            )
        }
        Surface(shape = CircleShape, color = Color.Black.copy(alpha = 0.55f), contentColor = Color.White, modifier = Modifier.align(Alignment.TopStart).padding(12.dp)) {
            Row(Modifier.padding(horizontal = 10.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Cached, contentDescription = null, modifier = Modifier.size(16.dp))
                Text("Drag to rotate", style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
fun VideoPlayer(url: String, playing: Boolean, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val player = remember(url) {
        ExoPlayer.Builder(context).build().apply {
            setMediaItem(MediaItem.fromUri(url))
            prepare()
        }
    }
    DisposableEffect(player) { onDispose { player.release() } }
    LaunchedEffect(playing) { if (!playing) player.pause() }
    AndroidView(
        factory = { ctx -> PlayerView(ctx).apply { this.player = player; useController = true } },
        update = { it.player = player },
        modifier = modifier.background(Color.Black),
    )
}
