package com.rently.app.feature.common

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.rently.app.core.designsystem.NetImage
import java.io.File
import java.util.UUID

/** Thumbnails of picked photos with upload progress, plus "Take photo" (CameraX) and "Choose" (Photo Picker). */
@Composable
fun PhotoPickerSection(
    items: List<UploadItem>,
    onAdd: (List<Uri>) -> Unit,
    onRemove: (String) -> Unit,
    onRetry: (String) -> Unit,
    max: Int = 12,
    allowVideo: Boolean = false,
    onAddVideo: ((Uri) -> Unit)? = null,
    allowPhotos: Boolean = true,
) {
    var camera by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(maxItems = max.coerceAtLeast(2))) { uris ->
        if (uris.isNotEmpty()) onAdd(uris)
    }
    val videoPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let { onAddVideo?.invoke(it) } }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> if (granted) camera = true }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (allowPhotos) {
                OutlinedButton(
                    onClick = {
                        if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) camera = true
                        else permission.launch(Manifest.permission.CAMERA)
                    },
                    enabled = items.size < max,
                ) {
                    Icon(Icons.Outlined.CameraAlt, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Take photo")
                }
                OutlinedButton(
                    onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    enabled = items.size < max,
                ) {
                    Icon(Icons.Outlined.PhotoLibrary, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Choose")
                }
            }
            if (allowVideo && onAddVideo != null) {
                OutlinedButton(onClick = { videoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly)) }) { Text("Add video (max 50 MB)") }
            }
        }
        if (items.isNotEmpty()) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(items, key = { it.key }) { item -> Thumb(item, onRemove, onRetry) }
            }
        }
        if (allowPhotos) {
            Text(
                "${items.count { it.path != null }} of $max uploaded",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    if (camera) CameraCaptureDialog(onCaptured = { onAdd(listOf(it)) }, onDismiss = { camera = false })
}

@Composable
private fun Thumb(item: UploadItem, onRemove: (String) -> Unit, onRetry: (String) -> Unit) {
    Box(Modifier.size(88.dp)) {
        NetImage(
            item.uri.toString(),
            contentDescription = null,
            modifier = Modifier.fillMaxSize().clip(MaterialTheme.shapes.medium)
                .then(if (item.error != null) Modifier.border(2.dp, MaterialTheme.colorScheme.error, MaterialTheme.shapes.medium) else Modifier),
        )
        when {
            item.uploading -> Box(Modifier.fillMaxSize().clip(MaterialTheme.shapes.medium).background(Color.Black.copy(alpha = 0.4f)), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(24.dp).semantics { contentDescription = "Uploading" }, color = Color.White, strokeWidth = 2.dp)
            }
            item.error != null -> IconButton(onClick = { onRetry(item.key) }, modifier = Modifier.align(Alignment.Center)) {
                Surface(shape = CircleShape, color = MaterialTheme.colorScheme.errorContainer) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Retry upload: ${item.error}", modifier = Modifier.padding(6.dp))
                }
            }
        }
        Surface(
            shape = CircleShape,
            color = Color.Black.copy(alpha = 0.6f),
            modifier = Modifier.align(Alignment.TopEnd).padding(4.dp).size(24.dp).clickable { onRemove(item.key) },
        ) {
            Icon(Icons.Filled.Close, contentDescription = "Remove photo", tint = Color.White, modifier = Modifier.padding(4.dp))
        }
    }
}

/** Full-screen CameraX capture. Each shot is saved to the app cache and returned as a file Uri. */
@Composable
fun CameraCaptureDialog(onCaptured: (Uri) -> Unit, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val controller = remember {
        LifecycleCameraController(context).apply {
            setEnabledUseCases(LifecycleCameraController.IMAGE_CAPTURE)
            cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA
        }
    }
    var count by remember { mutableIntStateOf(0) }
    var capturing by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    DisposableEffect(lifecycleOwner) {
        controller.bindToLifecycle(lifecycleOwner)
        onDispose { controller.unbind() }
    }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            AndroidView(
                factory = { PreviewView(it).apply { this.controller = controller; scaleType = PreviewView.ScaleType.FILL_CENTER } },
                modifier = Modifier.fillMaxSize(),
            )
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss) { Icon(Icons.Filled.Close, contentDescription = "Close camera", tint = Color.White) }
                    Spacer(Modifier.weight(1f))
                    if (count > 0) Text("$count taken", color = Color.White, style = MaterialTheme.typography.labelLarge)
                }
                Spacer(Modifier.weight(1f))
                error?.let { Text(it, color = Color.White, modifier = Modifier.padding(8.dp)) }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    Spacer(Modifier.size(64.dp))
                    Box(
                        Modifier.size(76.dp).clip(CircleShape).border(4.dp, Color.White, CircleShape).padding(6.dp).clip(CircleShape)
                            .background(if (capturing) Color.Gray else Color.White)
                            .clickable(enabled = !capturing) {
                                capturing = true
                                capture(context, controller, onSaved = { uri ->
                                    count++
                                    capturing = false
                                    onCaptured(uri)
                                }, onError = {
                                    capturing = false
                                    error = "Couldn't take the photo. Try again."
                                })
                            }
                            .semantics { contentDescription = "Take photo" },
                    )
                    TextButton(onClick = onDismiss) { Text("Done", color = Color.White) }
                }
            }
        }
    }
}

private fun capture(context: Context, controller: LifecycleCameraController, onSaved: (Uri) -> Unit, onError: () -> Unit) {
    val dir = File(context.cacheDir, "captures").apply { mkdirs() }
    val file = File(dir, "${UUID.randomUUID()}.jpg")
    controller.takePicture(
        ImageCapture.OutputFileOptions.Builder(file).build(),
        ContextCompat.getMainExecutor(context),
        object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(output: ImageCapture.OutputFileResults) = onSaved(Uri.fromFile(file))
            override fun onError(exception: ImageCaptureException) = onError()
        },
    )
}
