package com.rently.app.feature.home

import androidx.lifecycle.viewModelScope
import com.rently.app.core.database.RecentProductEntity
import com.rently.app.core.datastore.SelectedArea
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.network.ErrorMessages
import com.rently.app.core.network.LocalityDto
import com.rently.app.core.network.MeDto
import com.rently.app.core.network.ProductSummaryDto
import com.rently.app.core.ui.PageResult
import com.rently.app.core.ui.Pager
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.data.AreaRepository
import com.rently.app.data.CatalogRepository
import com.rently.app.data.LibraryRepository
import com.rently.app.data.ProfileRepository
import com.rently.app.domain.SearchFilters
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class HomeViewModel @Inject constructor(
    private val catalog: CatalogRepository,
    private val areas: AreaRepository,
    private val library: LibraryRepository,
    profile: ProfileRepository,
) : RentlyViewModel() {

    val config: StateFlow<ConfigDto?> = catalog.config
    val area: StateFlow<SelectedArea?> = areas.area.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val me: StateFlow<MeDto?> = profile.me
    val recent: StateFlow<List<RecentProductEntity>> = library.recent.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val savedIds: StateFlow<Set<String>> = library.saved.map { list -> list.map { it.id }.toSet() }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())

    private val _serviceMessage = MutableStateFlow<String?>(null)
    val serviceMessage: StateFlow<String?> = _serviceMessage.asStateFlow()

    private val _locating = MutableStateFlow(false)
    val locating: StateFlow<Boolean> = _locating.asStateFlow()

    val feed = Pager(viewModelScope) { page ->
        val a = area.value
        val result = catalog.products(SearchFilters(), a?.lat, a?.lng, page)
        PageResult(result.page.items, result.page.hasMore, result.page.total, result.fromCache)
    }

    init {
        viewModelScope.launch {
            runCatching { catalog.loadConfig() }
            area.filterNotNull().map { it.lat to it.lng }.distinctUntilChanged().collect { feed.refresh() }
        }
        viewModelScope.launch {
            // Without any area (config not reachable) still try an unfiltered feed so cached results show offline.
            kotlinx.coroutines.delay(1500)
            if (area.value == null && feed.state.value.items.isEmpty()) feed.refresh()
        }
    }

    fun refresh() {
        viewModelScope.launch { runCatching { catalog.loadConfig(force = true) } }
        feed.refresh(showSpinner = true)
    }

    fun chooseLocality(l: LocalityDto) {
        _serviceMessage.value = if (l.isEnabled) null else config.value?.launchMessage
        viewModelScope.launch { areas.choose(l) }
    }

    fun useDeviceLocation() {
        if (_locating.value) return
        viewModelScope.launch {
            _locating.value = true
            try {
                val result = areas.useDeviceLocation()
                if (result == null) {
                    message("Couldn't get your location. Turn on location services or pick a neighbourhood.")
                } else {
                    _serviceMessage.value = if (result.inServiceArea) null else result.message
                }
            } catch (e: Exception) {
                message(ErrorMessages.from(e))
            } finally {
                _locating.value = false
            }
        }
    }

    fun toggleSave(item: ProductSummaryDto) {
        viewModelScope.launch {
            val saved = item.id in savedIds.value
            library.setSaved(LibraryRepository.fromSummary(item), !saved)
        }
    }
}
