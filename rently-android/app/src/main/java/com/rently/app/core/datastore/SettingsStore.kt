package com.rently.app.core.datastore

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.doublePreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

private val Context.settingsDataStore: DataStore<Preferences> by preferencesDataStore(name = "settings")

/** The area the user browses. Only an approximate point is kept; precise device location is never stored. */
data class SelectedArea(val localityId: String?, val name: String, val lat: Double, val lng: Double, val fromDevice: Boolean)

enum class ThemeMode { System, Light, Dark }

data class AppSettings(
    val onboardingDone: Boolean = false,
    val serverUrl: String? = null,
    val area: SelectedArea? = null,
    val themeMode: ThemeMode = ThemeMode.System,
    val notificationsAsked: Boolean = false,
    val lastNotificationSeenAt: String? = null,
)

@Singleton
class SettingsStore @Inject constructor(@ApplicationContext private val context: Context) {
    private object Keys {
        val onboarding = booleanPreferencesKey("onboarding_done")
        val server = stringPreferencesKey("server_url")
        val areaId = stringPreferencesKey("area_id")
        val areaName = stringPreferencesKey("area_name")
        val areaLat = doublePreferencesKey("area_lat")
        val areaLng = doublePreferencesKey("area_lng")
        val areaFromDevice = booleanPreferencesKey("area_from_device")
        val theme = stringPreferencesKey("theme")
        val notifAsked = booleanPreferencesKey("notifications_asked")
        val lastSeen = stringPreferencesKey("last_notification_seen")
    }

    val settings: Flow<AppSettings> = context.settingsDataStore.data.map { p ->
        AppSettings(
            onboardingDone = p[Keys.onboarding] ?: false,
            serverUrl = p[Keys.server],
            area = p[Keys.areaName]?.let { name ->
                SelectedArea(p[Keys.areaId], name, p[Keys.areaLat] ?: 0.0, p[Keys.areaLng] ?: 0.0, p[Keys.areaFromDevice] ?: false)
            },
            themeMode = p[Keys.theme]?.let { runCatching { ThemeMode.valueOf(it) }.getOrNull() } ?: ThemeMode.System,
            notificationsAsked = p[Keys.notifAsked] ?: false,
            lastNotificationSeenAt = p[Keys.lastSeen],
        )
    }

    suspend fun snapshot(): AppSettings = settings.first()

    suspend fun setOnboardingDone() = context.settingsDataStore.edit { it[Keys.onboarding] = true }

    suspend fun setServerUrl(url: String?) = context.settingsDataStore.edit {
        if (url.isNullOrBlank()) it.remove(Keys.server) else it[Keys.server] = url
    }

    suspend fun setArea(area: SelectedArea) = context.settingsDataStore.edit {
        if (area.localityId == null) it.remove(Keys.areaId) else it[Keys.areaId] = area.localityId
        it[Keys.areaName] = area.name
        it[Keys.areaLat] = area.lat
        it[Keys.areaLng] = area.lng
        it[Keys.areaFromDevice] = area.fromDevice
    }

    suspend fun setTheme(mode: ThemeMode) = context.settingsDataStore.edit { it[Keys.theme] = mode.name }

    suspend fun setNotificationsAsked() = context.settingsDataStore.edit { it[Keys.notifAsked] = true }

    suspend fun setLastNotificationSeen(iso: String) = context.settingsDataStore.edit { it[Keys.lastSeen] = iso }
}
