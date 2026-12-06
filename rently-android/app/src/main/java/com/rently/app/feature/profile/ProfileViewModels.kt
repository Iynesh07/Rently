package com.rently.app.feature.profile

import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.BuildConfig
import com.rently.app.core.database.RecentProductEntity
import com.rently.app.core.database.SavedProductEntity
import com.rently.app.core.datastore.AppSettings
import com.rently.app.core.datastore.SettingsStore
import com.rently.app.core.datastore.ThemeMode
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.network.MeDto
import com.rently.app.core.network.NotificationDto
import com.rently.app.core.network.PublicUserDto
import com.rently.app.core.network.RentlyApi
import com.rently.app.core.network.ServerConfig
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.PageResult
import com.rently.app.core.ui.Pager
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.core.util.Validation
import com.rently.app.data.AuthRepository
import com.rently.app.data.CatalogRepository
import com.rently.app.data.LibraryRepository
import com.rently.app.data.ProfileRepository
import com.rently.app.data.UploadKind
import com.rently.app.data.UploadRepository
import com.rently.app.navigation.UserRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class ProfileViewModel @Inject constructor(
    private val profile: ProfileRepository,
    private val auth: AuthRepository,
    private val uploads: UploadRepository,
    private val server: ServerConfig,
) : RentlyViewModel() {
    val me: StateFlow<MeDto?> = profile.me
    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    fun refresh() {
        viewModelScope.launch {
            runCatching { profile.refresh() }
                .onSuccess { _error.value = null }
                .onFailure { if (me.value == null) _error.value = com.rently.app.core.network.ErrorMessages.from(it) }
        }
    }

    fun uploadAvatar(uri: Uri) = action("Photo updated.") {
        uploads.upload(uri, UploadKind.Avatar)
        profile.refresh()
    }

    fun requestDeletion() = action("Deletion requested. Our team will contact you to confirm.") { profile.requestDeletion() }

    fun logout() = action { auth.logout() }

    fun webUrl(path: String) = server.webUrl(path)
}

@HiltViewModel
class EditProfileViewModel @Inject constructor(private val profile: ProfileRepository, catalog: CatalogRepository) : RentlyViewModel() {
    val config: StateFlow<ConfigDto?> = catalog.config
    private val me = profile.me.value
    private val _name = MutableStateFlow(me?.fullName.orEmpty())
    val name: StateFlow<String> = _name.asStateFlow()
    private val _bio = MutableStateFlow(me?.bio.orEmpty())
    val bio: StateFlow<String> = _bio.asStateFlow()
    private val _locality = MutableStateFlow(me?.homeLocalityId)
    val locality: StateFlow<String?> = _locality.asStateFlow()
    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()

    fun setName(v: String) { _name.value = v.take(120) }
    fun setBio(v: String) { _bio.value = v.take(600) }
    fun setLocality(v: String?) { _locality.value = v }

    fun save() {
        Validation.fullName(_name.value)?.let { return message(it) }
        action("Profile saved.") {
            profile.update(_name.value, _bio.value, _locality.value)
            _done.value = true
        }
    }
}

@HiltViewModel
class VerificationViewModel @Inject constructor(private val profile: ProfileRepository) : RentlyViewModel() {
    val me: StateFlow<MeDto?> = profile.me
    private val _phone = MutableStateFlow(profile.me.value?.phone?.removePrefix("+91").orEmpty())
    val phone: StateFlow<String> = _phone.asStateFlow()
    private val _code = MutableStateFlow("")
    val code: StateFlow<String> = _code.asStateFlow()
    private val _codeSent = MutableStateFlow(false)
    val codeSent: StateFlow<Boolean> = _codeSent.asStateFlow()
    private val _sandboxCode = MutableStateFlow<String?>(null)
    /** Only returned by non-production servers that have no SMS provider configured. */
    val sandboxCode: StateFlow<String?> = _sandboxCode.asStateFlow()

    fun setPhone(v: String) { _phone.value = v.filter { it.isDigit() || it == '+' }.take(13) }
    fun setCode(v: String) { _code.value = v.filter(Char::isDigit).take(6) }

    fun sendCode() {
        val normalized = Validation.normalizeIndianMobile(_phone.value) ?: return message("Enter a valid Indian mobile number.")
        action("Code sent by SMS.") {
            _sandboxCode.value = profile.sendPhoneCode(normalized)
            _codeSent.value = true
        }
    }

    fun verify() {
        val normalized = Validation.normalizeIndianMobile(_phone.value) ?: return message("Enter a valid Indian mobile number.")
        if (_code.value.length != 6) return message("Enter the 6-digit code.")
        action("Phone number verified.") {
            profile.verifyPhone(normalized, _code.value)
            _codeSent.value = false
            _code.value = ""
            _sandboxCode.value = null
        }
    }

    fun requestIdentity() = action("Verification requested. We'll guide you through the next step.") { profile.requestIdentity() }
}

@HiltViewModel
class BusinessViewModel @Inject constructor(private val profile: ProfileRepository) : RentlyViewModel() {
    private val _name = MutableStateFlow(profile.me.value?.business?.name.orEmpty())
    val name: StateFlow<String> = _name.asStateFlow()
    private val _description = MutableStateFlow(profile.me.value?.business?.description.orEmpty())
    val description: StateFlow<String> = _description.asStateFlow()
    val me: StateFlow<MeDto?> = profile.me
    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()

    fun setName(v: String) { _name.value = v.take(120) }
    fun setDescription(v: String) { _description.value = v.take(1000) }

    fun save() {
        if (_name.value.trim().length < 2) return message("Enter your business name.")
        action("Business details saved. Verification is reviewed by our team.") {
            profile.saveBusiness(_name.value, _description.value)
            _done.value = true
        }
    }
}

@HiltViewModel
class SavedViewModel @Inject constructor(private val library: LibraryRepository) : RentlyViewModel() {
    val saved: StateFlow<List<SavedProductEntity>> = library.saved.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val recent: StateFlow<List<RecentProductEntity>> = library.recent.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    fun unsave(item: SavedProductEntity) = viewModelScope.launch { library.setSaved(item, false) }
    fun clearRecent() = viewModelScope.launch { library.clearRecent() }
}

@HiltViewModel
class NotificationsViewModel @Inject constructor(private val profile: ProfileRepository) : RentlyViewModel() {
    val list = Pager(viewModelScope) { page ->
        val r = profile.notifications(page)
        PageResult(r.items, r.hasMore, r.total)
    }

    init { list.refresh() }

    fun open(n: NotificationDto) {
        if (n.readAt == null) viewModelScope.launch { runCatching { profile.markRead(n.id) } }
    }

    fun markAllRead() = action("All caught up.") {
        profile.markAllRead()
        list.refresh()
    }
}

@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val settings: SettingsStore,
    private val server: ServerConfig,
    private val api: RentlyApi,
    private val catalog: CatalogRepository,
) : RentlyViewModel() {
    val state: StateFlow<AppSettings?> = settings.settings.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val allowCustomServer = server.allowCustom
    val defaultServer = server.defaultUrl.toString()
    val currentServer: String get() = server.baseUrl.toString()
    val version = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"

    private val _serverInput = MutableStateFlow(server.baseUrl.toString())
    val serverInput: StateFlow<String> = _serverInput.asStateFlow()

    fun setServerInput(v: String) { _serverInput.value = v.trim().take(200) }

    fun setTheme(mode: ThemeMode) = viewModelScope.launch { settings.setTheme(mode) }

    /** Checks /health on the new address before switching to it. */
    fun saveServer() {
        val url = ServerConfig.normalize(_serverInput.value) ?: return message("Enter a valid address, e.g. http://192.168.1.20:3000")
        val previous = server.baseUrl.toString()
        action {
            server.apply(url.toString())
            try {
                api.health()
            } catch (e: Exception) {
                server.apply(previous)
                throw e
            }
            settings.setServerUrl(if (url == server.defaultUrl) null else url.toString())
            runCatching { catalog.loadConfig(force = true) }
            _serverInput.update { url.toString() }
            message("Connected to $url")
        }
    }

    fun resetServer() {
        _serverInput.value = defaultServer
        saveServer()
    }
}

@HiltViewModel
class UserViewModel @Inject constructor(
    private val catalog: CatalogRepository,
    private val profile: ProfileRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    val id = savedState.toRoute<UserRoute>().id
    private val _user = MutableStateFlow<Load<PublicUserDto>>(Load.Loading)
    val user: StateFlow<Load<PublicUserDto>> = _user.asStateFlow()

    init { load() }

    fun load() = viewModelScope.launch { loadInto(_user) { catalog.user(id) } }

    fun report(reason: String, details: String) = action("Thanks. Our team will review this profile.") {
        profile.report("user", id, reason, details)
    }
}
