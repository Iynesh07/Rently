package com.rently.app.feature.booking

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.EmptyState
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PhotoStrip
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.network.MessageDto
import com.rently.app.core.network.MessagesDto
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.core.util.Dates
import com.rently.app.data.BookingRepository
import com.rently.app.data.UploadKind
import com.rently.app.data.UploadRepository
import com.rently.app.navigation.ChatRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class ChatViewModel @Inject constructor(
    private val repo: BookingRepository,
    private val uploads: UploadRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    private val route = savedState.toRoute<ChatRoute>()
    val title = route.title

    private val _thread = MutableStateFlow<Load<MessagesDto>>(Load.Loading)
    val thread: StateFlow<Load<MessagesDto>> = _thread.asStateFlow()
    private val _draft = MutableStateFlow("")
    val draft: StateFlow<String> = _draft.asStateFlow()
    private val _sending = MutableStateFlow(false)
    val sending: StateFlow<Boolean> = _sending.asStateFlow()
    private var polling: Job? = null

    fun setDraft(v: String) { _draft.value = v.take(2000) }

    /** Messages refresh every 5 seconds while the chat is visible (no realtime socket on mobile yet). */
    fun startPolling() {
        polling?.cancel()
        polling = viewModelScope.launch {
            while (isActive) {
                loadInto(_thread, showLoading = false) { repo.messages(route.bookingId) }
                delay(5_000)
            }
        }
    }

    fun stopPolling() { polling?.cancel() }

    fun send(attachment: Uri? = null) {
        val text = _draft.value.trim()
        if (text.isEmpty() && attachment == null) return
        if (_sending.value) return
        viewModelScope.launch {
            _sending.value = true
            try {
                val paths = attachment?.let { listOfNotNull(uploads.upload(it, UploadKind.Chat, bookingId = route.bookingId).path) }.orEmpty()
                repo.sendMessage(route.bookingId, text.ifEmpty { "Photo" }, paths)
                _draft.value = ""
                _thread.value = Load.Ready(repo.messages(route.bookingId))
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                message(com.rently.app.core.network.ErrorMessages.from(e))
            } finally {
                _sending.value = false
            }
        }
    }
}

@Composable
fun ChatScreen(onBack: () -> Unit, vm: ChatViewModel = hiltViewModel()) {
    val thread by vm.thread.collectAsStateWithLifecycle()
    val draft by vm.draft.collectAsStateWithLifecycle()
    val sending by vm.sending.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LifecycleResumeEffect(Unit) {
        vm.startPolling()
        onPauseOrDispose { vm.stopPolling() }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let { vm.send(it) } }

    RentlyScaffold(
        topBar = { BackTopBar(vm.title.ifEmpty { "Messages" }, onBack) },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).imePadding()) {
            Box(Modifier.weight(1f)) {
                when (val s = thread) {
                    Load.Loading -> LoadingState()
                    is Load.Failed -> ErrorState(s.message, vm::startPolling, offline = s.offline)
                    is Load.Ready -> Messages(s.data)
                }
            }
            val closed = (thread as? Load.Ready)?.data?.closed == true
            if (closed) {
                NoteCard(null, "This conversation is closed because the booking was cancelled.", tone = NoteTone.Info, modifier = Modifier.padding(12.dp))
            } else {
                Surface(tonalElevation = 2.dp) {
                    Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(8.dp), verticalAlignment = Alignment.Bottom) {
                        IconButton(onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, enabled = !sending) {
                            Icon(Icons.Outlined.AddPhotoAlternate, contentDescription = "Send a photo")
                        }
                        OutlinedTextField(
                            value = draft,
                            onValueChange = vm::setDraft,
                            placeholder = { Text("Write a message") },
                            maxLines = 5,
                            shape = MaterialTheme.shapes.extraLarge,
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Default),
                            modifier = Modifier.weight(1f).testTag("chat_input"),
                        )
                        IconButton(onClick = { vm.send() }, enabled = draft.isNotBlank() && !sending) {
                            if (sending) CircularProgressIndicator(Modifier.padding(8.dp), strokeWidth = 2.dp)
                            else Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Messages(data: MessagesDto) {
    if (data.items.isEmpty()) {
        EmptyState(
            Icons.AutoMirrored.Outlined.Chat,
            "No messages yet",
            if (data.contactSharing) "Coordinate the handover here." else "Ask a question about the item. Phone numbers and emails are hidden until the booking is confirmed.",
        )
        return
    }
    val list = rememberLazyListState()
    LaunchedEffect(data.items.size) { list.animateScrollToItem(data.items.lastIndex) }
    LazyColumn(
        state = list,
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.fillMaxSize().testTag("chat_list"),
    ) {
        if (!data.contactSharing) item {
            NoteCard(null, "For your safety, contact details are masked until the booking is confirmed. Keep payments on Rently.", tone = NoteTone.Info)
        }
        items(data.items, key = { it.id }) { Bubble(it) }
    }
}

@Composable
private fun Bubble(m: MessageDto) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (m.mine) Arrangement.End else Arrangement.Start) {
        Column(
            Modifier.widthIn(max = 320.dp)
                .background(
                    if (m.mine) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
                    RoundedCornerShape(18.dp, 18.dp, if (m.mine) 4.dp else 18.dp, if (m.mine) 18.dp else 4.dp),
                )
                .padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            if (m.attachmentUrls.isNotEmpty()) {
                PhotoStrip(m.attachmentUrls, size = 160.dp, label = "Attached photo")
                Spacer(Modifier.padding(2.dp))
            }
            Text(m.content, color = if (m.mine) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
            Text(
                Dates.relative(m.createdAt) + if (m.mine && m.readAt != null) " · Seen" else "",
                style = MaterialTheme.typography.labelSmall,
                color = (if (m.mine) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant).copy(alpha = 0.8f),
            )
        }
    }
}
