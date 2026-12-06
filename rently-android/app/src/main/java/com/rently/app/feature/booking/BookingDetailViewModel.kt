package com.rently.app.feature.booking

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.network.BookingDetailDto
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.data.BookingRepository
import com.rently.app.domain.BookingActionUi
import com.rently.app.domain.BookingActions
import com.rently.app.navigation.BookingRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class BookingDetailViewModel @Inject constructor(
    private val repo: BookingRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    val id: String = savedState.toRoute<BookingRoute>().id

    private val _detail = MutableStateFlow<Load<BookingDetailDto>>(Load.Loading)
    val detail: StateFlow<Load<BookingDetailDto>> = _detail.asStateFlow()

    fun load(showLoading: Boolean = _detail.value !is Load.Ready) {
        viewModelScope.launch { loadInto(_detail, showLoading) { repo.detail(id) } }
    }

    fun actions(d: BookingDetailDto): List<BookingActionUi> = BookingActions.map(d.actions, d.party)

    private fun mutate(success: String, block: suspend () -> Unit) = action(success) {
        block()
        _detail.value = Load.Ready(repo.detail(id))
    }

    fun accept() = mutate("Request accepted. The renter has been asked to pay.") { repo.accept(id) }
    fun decline(reason: String) = mutate("Request declined.") { repo.decline(id, reason) }
    fun cancel(reason: String) = mutate("Booking cancelled. Any refund is processed automatically.") { repo.cancel(id, reason) }
    fun completeWithoutIssues() = mutate("Rental completed. The deposit is being released.") { repo.complete(id) }
    fun withdrawClaim(claimId: String) = mutate("Claim withdrawn.") { repo.withdrawClaim(claimId) }
    fun appeal(message: String) = mutate("Appeal sent. Our team will get back to you.") { repo.appeal(id, message) }
}
