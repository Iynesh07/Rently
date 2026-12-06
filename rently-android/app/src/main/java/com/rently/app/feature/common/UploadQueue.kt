package com.rently.app.feature.common

import android.net.Uri
import com.rently.app.core.network.ErrorMessages
import com.rently.app.core.network.UploadDto
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

data class UploadItem(
    val key: String,
    val uri: Uri,
    val path: String? = null,
    val remoteUrl: String? = null,
    val uploading: Boolean = true,
    val error: String? = null,
)

/** Uploads picked photos immediately (so the final submit is fast) and tracks each one's state. */
class UploadQueue(
    private val scope: CoroutineScope,
    private val max: Int = 12,
    private val onUploaded: (UploadDto) -> Unit = {},
    private val upload: suspend (Uri) -> UploadDto,
) {
    private val _items = MutableStateFlow<List<UploadItem>>(emptyList())
    val items: StateFlow<List<UploadItem>> = _items.asStateFlow()

    val paths: List<String> get() = _items.value.mapNotNull { it.path }
    val busy: Boolean get() = _items.value.any { it.uploading }
    val hasErrors: Boolean get() = _items.value.any { it.error != null }

    fun add(uris: List<Uri>) {
        val room = (max - _items.value.size).coerceAtLeast(0)
        uris.take(room).forEach { uri ->
            val item = UploadItem(UUID.randomUUID().toString(), uri)
            _items.update { it + item }
            start(item.key)
        }
    }

    fun remove(key: String) = _items.update { list -> list.filterNot { it.key == key } }

    fun retry(key: String) {
        _items.update { list -> list.map { if (it.key == key) it.copy(uploading = true, error = null) else it } }
        start(key)
    }

    private fun start(key: String) {
        val uri = _items.value.firstOrNull { it.key == key }?.uri ?: return
        scope.launch {
            val result = runCatching { upload(uri) }
            result.getOrNull()?.let(onUploaded)
            _items.update { list ->
                list.map { item ->
                    if (item.key != key) item
                    else result.fold(
                        onSuccess = { r -> item.copy(uploading = false, path = r.path ?: r.media?.id, remoteUrl = r.previewUrl ?: r.media?.mediaUrl ?: r.url) },
                        onFailure = { e -> item.copy(uploading = false, error = ErrorMessages.from(e)) },
                    )
                }
            }
        }
    }
}
