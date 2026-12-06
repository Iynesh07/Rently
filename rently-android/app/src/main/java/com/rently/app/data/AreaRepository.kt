package com.rently.app.data

import com.rently.app.core.datastore.SelectedArea
import com.rently.app.core.datastore.SettingsStore
import com.rently.app.core.location.LocationClient
import com.rently.app.core.network.LocalityDto
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.round

data class AreaState(val area: SelectedArea?, val inServiceArea: Boolean = true, val message: String? = null)

/** The neighbourhood used for nearby search. Device coordinates are rounded (~100 m) before they are stored or sent. */
@Singleton
class AreaRepository @Inject constructor(
    private val settings: SettingsStore,
    private val catalog: CatalogRepository,
    private val location: LocationClient,
) {
    val area: Flow<SelectedArea?> = combine(settings.settings, catalog.config) { s, config ->
        s.area ?: config?.localities?.firstOrNull { it.isEnabled && it.lat != null && it.lng != null }?.let(::fromLocality)
    }

    suspend fun choose(locality: LocalityDto) = settings.setArea(fromLocality(locality))

    /** Uses the device location. Returns the resolved state, or null if location is unavailable. */
    suspend fun useDeviceLocation(): AreaState? {
        val loc = location.current() ?: return null
        val lat = round(loc.latitude * 1000) / 1000
        val lng = round(loc.longitude * 1000) / 1000
        val resolved = catalog.resolveLocation(lat, lng)
        val area = SelectedArea(
            localityId = resolved.locality?.id,
            name = resolved.locality?.name ?: "Your location",
            lat = lat,
            lng = lng,
            fromDevice = true,
        )
        settings.setArea(area)
        return AreaState(area, resolved.inServiceArea, resolved.message)
    }

    companion object {
        fun fromLocality(l: LocalityDto) = SelectedArea(l.id, l.name, l.lat ?: 0.0, l.lng ?: 0.0, fromDevice = false)
    }
}
