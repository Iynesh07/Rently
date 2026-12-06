package com.rently.app

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.rently.app.core.datastore.AppSettings
import com.rently.app.core.datastore.SessionStore
import com.rently.app.core.datastore.SettingsStore
import com.rently.app.core.network.ServerConfig
import com.rently.app.core.network.SessionDto
import com.rently.app.core.notifications.NotificationSyncWorker
import com.rently.app.data.CatalogRepository
import com.rently.app.data.ProfileRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class MainViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val settingsStore: SettingsStore,
    private val sessions: SessionStore,
    private val server: ServerConfig,
    private val catalog: CatalogRepository,
    private val profile: ProfileRepository,
) : ViewModel() {

    private val _ready = MutableStateFlow(false)
    val ready: StateFlow<Boolean> = _ready.asStateFlow()

    val settings: StateFlow<AppSettings?> = settingsStore.settings.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val session: StateFlow<SessionDto?> = sessions.session
    val expired = sessions.expired

    private val _pendingLink = MutableStateFlow<String?>(null)
    val pendingLink: StateFlow<String?> = _pendingLink.asStateFlow()

    init {
        viewModelScope.launch {
            server.apply(settingsStore.snapshot().serverUrl)
            sessions.load()
            _ready.value = true
            runCatching { catalog.loadConfig() }
        }
        viewModelScope.launch {
            sessions.session.map { it?.userId }.distinctUntilChanged().collect { userId ->
                if (userId != null) {
                    runCatching { profile.refresh() }
                    NotificationSyncWorker.schedule(context)
                } else {
                    NotificationSyncWorker.cancel(context)
                }
            }
        }
    }

    fun finishOnboarding() {
        viewModelScope.launch { settingsStore.setOnboardingDone() }
    }

    fun markNotificationsAsked() {
        viewModelScope.launch { settingsStore.setNotificationsAsked() }
    }

    fun openLink(link: String?) {
        _pendingLink.value = link
    }

    fun webUrl(path: String): String = server.webUrl(path)

    fun consumeLink() {
        _pendingLink.value = null
    }
}
