package com.rently.app.core.datastore

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.rently.app.core.network.SessionDto
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json

/** Where the encrypted session blob lives. Abstracted so tests can run without the Android Keystore. */
interface SessionPersistence {
    suspend fun read(): String?
    suspend fun write(value: String?)
}

private val Context.sessionDataStore: DataStore<Preferences> by preferencesDataStore(name = "session")

class EncryptedSessionPersistence(private val context: Context, private val cipher: SecretCipher) : SessionPersistence {
    private val key = stringPreferencesKey("session")

    override suspend fun read(): String? = context.sessionDataStore.data.first()[key]?.let(cipher::decrypt)

    override suspend fun write(value: String?) {
        context.sessionDataStore.edit { prefs ->
            if (value == null) prefs.remove(key) else prefs[key] = cipher.encrypt(value)
        }
    }
}

/** In-memory view of the signed-in session, backed by encrypted storage. Thread-safe for OkHttp's authenticator. */
class SessionStore(private val persistence: SessionPersistence, private val json: Json) {
    private val mutex = Mutex()
    private val _session = MutableStateFlow<SessionDto?>(null)
    val session: StateFlow<SessionDto?> = _session.asStateFlow()

    private val _loaded = MutableStateFlow(false)
    val loaded: StateFlow<Boolean> = _loaded.asStateFlow()

    private val _expired = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    /** Emits when a refresh fails and the user must sign in again. */
    val expired: SharedFlow<Unit> = _expired

    fun current(): SessionDto? = _session.value

    suspend fun load() {
        if (_loaded.value) return
        mutex.withLock {
            val stored = runCatching { persistence.read() }.getOrNull()
            _session.value = stored?.let { runCatching { json.decodeFromString(SessionDto.serializer(), it) }.getOrNull() }
            _loaded.value = true
        }
    }

    suspend fun save(session: SessionDto?) {
        mutex.withLock {
            _session.value = session
            persistence.write(session?.let { json.encodeToString(SessionDto.serializer(), it) })
        }
    }

    /** Called from OkHttp threads. */
    fun saveBlocking(session: SessionDto) = runBlocking { save(session) }

    fun expireBlocking() {
        runBlocking { save(null) }
        _expired.tryEmit(Unit)
    }
}
