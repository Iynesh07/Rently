package com.rently.app.feature.explore

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.datastore.SelectedArea
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.network.ProductSummaryDto
import com.rently.app.core.ui.PageResult
import com.rently.app.core.ui.Pager
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.data.AreaRepository
import com.rently.app.data.CatalogRepository
import com.rently.app.data.LibraryRepository
import com.rently.app.domain.SearchFilters
import com.rently.app.navigation.ExploreRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

@OptIn(FlowPreview::class)
@HiltViewModel
class ExploreViewModel @Inject constructor(
    private val catalog: CatalogRepository,
    areas: AreaRepository,
    private val library: LibraryRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {

    private val args = runCatching { savedState.toRoute<ExploreRoute>() }.getOrDefault(ExploreRoute())

    private val _filters = MutableStateFlow(SearchFilters(query = args.query.orEmpty(), category = args.category))
    val filters: StateFlow<SearchFilters> = _filters.asStateFlow()

    val config: StateFlow<ConfigDto?> = catalog.config
    val area: StateFlow<SelectedArea?> = areas.area.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val savedIds: StateFlow<Set<String>> = library.saved.map { l -> l.map { it.id }.toSet() }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())

    val results = Pager(viewModelScope) { page ->
        val a = area.value
        val r = catalog.products(_filters.value, a?.lat, a?.lng, page)
        PageResult(r.page.items, r.page.hasMore, r.page.total, r.fromCache)
    }

    init {
        results.refresh()
        viewModelScope.launch { runCatching { catalog.loadConfig() } }
        viewModelScope.launch {
            // Typing is debounced; every other filter change applies immediately.
            combine(_filters, area.map { it?.lat to it?.lng }.distinctUntilChanged()) { f, _ -> f }
                .drop(1)
                .debounce { 350L }
                .distinctUntilChanged()
                .collect { results.refresh() }
        }
    }

    fun setQuery(q: String) = _filters.update { it.copy(query = q.take(80)) }
    fun setCategory(slug: String?) = _filters.update { it.copy(category = slug) }
    fun apply(f: SearchFilters) = _filters.update { f.copy(query = it.query) }
    fun clearFilters() = _filters.update { SearchFilters(query = it.query, category = it.category) }

    fun toggleSave(item: ProductSummaryDto) {
        viewModelScope.launch { library.setSaved(LibraryRepository.fromSummary(item), item.id !in savedIds.value) }
    }
}
