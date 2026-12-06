package com.rently.app.feature.product

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.datastore.SelectedArea
import com.rently.app.core.datastore.SessionStore
import com.rently.app.core.network.ProductDetailDto
import com.rently.app.core.network.ProductSummaryDto
import com.rently.app.core.network.ServerConfig
import com.rently.app.core.network.SessionDto
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.data.AreaRepository
import com.rently.app.data.CatalogRepository
import com.rently.app.data.LibraryRepository
import com.rently.app.data.ProfileRepository
import com.rently.app.navigation.ProductRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import javax.inject.Inject

@HiltViewModel
class ProductViewModel @Inject constructor(
    private val catalog: CatalogRepository,
    private val library: LibraryRepository,
    private val profile: ProfileRepository,
    private val server: ServerConfig,
    private val areas: AreaRepository,
    sessions: SessionStore,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    val id: String = savedState.toRoute<ProductRoute>().id

    private val _detail = MutableStateFlow<Load<ProductDetailDto>>(Load.Loading)
    val detail: StateFlow<Load<ProductDetailDto>> = _detail.asStateFlow()

    private val _similar = MutableStateFlow<List<ProductSummaryDto>>(emptyList())
    val similar: StateFlow<List<ProductSummaryDto>> = _similar.asStateFlow()

    val saved: StateFlow<Boolean> = library.isSaved(id).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)
    val session: StateFlow<SessionDto?> = sessions.session

    init { load() }

    fun load() {
        viewModelScope.launch {
            val a = withTimeoutOrNull(1_500) { areas.area.filterNotNull().first() }
            loadInto(_detail) { catalog.product(id, a?.lat, a?.lng) }
            runCatching { _similar.value = catalog.similar(id, a?.lat, a?.lng).items }
        }
    }

    fun media(url: String?): String? = server.media(url)

    fun shareUrl(): String = server.webUrl("products/$id")

    fun toggleSave() {
        val d = (_detail.value as? Load.Ready)?.data ?: return
        viewModelScope.launch { library.setSaved(LibraryRepository.fromDetail(d), !saved.value) }
    }

    fun report(reason: String, details: String) = action(success = "Thanks. Our team will review this listing.") {
        profile.report("product", id, reason, details)
    }
}
