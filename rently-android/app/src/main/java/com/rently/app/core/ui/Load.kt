package com.rently.app.core.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.rently.app.core.network.ErrorMessages
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch

/** Screen data lifecycle. */
sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Ready<T>(val data: T) : Load<T>
    data class Failed(val message: String, val offline: Boolean = false) : Load<Nothing>
}

val <T> Load<T>.dataOrNull: T? get() = (this as? Load.Ready)?.data

/** Base ViewModel with one-shot snackbar messages and a guarded "busy" action runner. */
abstract class RentlyViewModel : ViewModel() {
    private val _messages = Channel<String>(Channel.BUFFERED)
    val messages: Flow<String> = _messages.receiveAsFlow()

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    protected fun message(text: String) {
        _messages.trySend(text)
    }

    /** Runs a user action once at a time; failures become a friendly snackbar message. */
    protected fun action(success: String? = null, onError: ((Throwable) -> Unit)? = null, block: suspend () -> Unit) {
        if (_busy.value) return
        viewModelScope.launch {
            _busy.value = true
            try {
                block()
                success?.let(::message)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                onError?.invoke(e) ?: message(ErrorMessages.from(e))
            } finally {
                _busy.value = false
            }
        }
    }

    protected suspend fun <T> loadInto(state: MutableStateFlow<Load<T>>, showLoading: Boolean = true, block: suspend () -> T) {
        if (showLoading || state.value !is Load.Ready) state.value = Load.Loading
        state.value = try {
            Load.Ready(block())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            if (state.value is Load.Ready<*> && !showLoading) {
                message(ErrorMessages.from(e))
                return
            }
            Load.Failed(ErrorMessages.from(e), ErrorMessages.isOffline(e))
        }
    }
}
