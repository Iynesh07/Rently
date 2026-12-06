package com.rently.app.feature.booking

import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.network.BookingDetailDto
import com.rently.app.core.network.ChecklistDto
import com.rently.app.core.network.PaymentStartDto
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.core.util.Money
import com.rently.app.data.BookingRepository
import com.rently.app.data.UploadKind
import com.rently.app.data.UploadRepository
import com.rently.app.feature.common.UploadQueue
import com.rently.app.navigation.CheckoutRoute
import com.rently.app.navigation.ClaimRespondRoute
import com.rently.app.navigation.ClaimRoute
import com.rently.app.navigation.ConditionRoute
import com.rently.app.navigation.ReviewRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

// ---------- Checkout ----------

@HiltViewModel
class CheckoutViewModel @Inject constructor(private val repo: BookingRepository, savedState: SavedStateHandle) : RentlyViewModel() {
    val bookingId = savedState.toRoute<CheckoutRoute>().bookingId

    private val _detail = MutableStateFlow<Load<BookingDetailDto>>(Load.Loading)
    val detail: StateFlow<Load<BookingDetailDto>> = _detail.asStateFlow()

    private val _order = MutableStateFlow<PaymentStartDto?>(null)
    val order: StateFlow<PaymentStartDto?> = _order.asStateFlow()

    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()

    init { load() }

    fun load() = viewModelScope.launch { loadInto(_detail) { repo.detail(bookingId) } }

    fun start() = action { _order.value = repo.startPayment(bookingId) }

    fun pay(success: Boolean) {
        val order = _order.value ?: return
        action(onError = { e ->
            message(com.rently.app.core.network.ErrorMessages.from(e))
            _order.value = null
        }) {
            repo.sandboxPay(bookingId, order.orderId, success)
            message("Payment confirmed. Your booking is confirmed.")
            _done.value = true
        }
    }
}

// ---------- Condition (handover / return) ----------

data class ChecklistForm(
    val matches: Boolean = true,
    val visibleDamage: String = "",
    val accessories: Set<String> = emptySet(),
    val identifying: String = "",
    val notes: String = "",
)

@HiltViewModel
class ConditionViewModel @Inject constructor(
    private val repo: BookingRepository,
    uploads: UploadRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    private val route = savedState.toRoute<ConditionRoute>()
    val bookingId = route.bookingId
    val stage = route.stage

    private val _detail = MutableStateFlow<Load<BookingDetailDto>>(Load.Loading)
    val detail: StateFlow<Load<BookingDetailDto>> = _detail.asStateFlow()

    private val _form = MutableStateFlow(ChecklistForm())
    val form: StateFlow<ChecklistForm> = _form.asStateFlow()

    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()

    val photos = UploadQueue(viewModelScope, max = 12) { uri: Uri -> uploads.upload(uri, UploadKind.Evidence, bookingId = bookingId) }

    init {
        viewModelScope.launch {
            loadInto(_detail) { repo.detail(bookingId) }
            (_detail.value as? Load.Ready)?.data?.let { d -> _form.update { it.copy(accessories = d.product.accessories.toSet()) } }
        }
    }

    fun update(change: (ChecklistForm) -> ChecklistForm) = _form.update(change)

    fun submit() {
        val f = _form.value
        when {
            photos.busy -> return message("Wait for the photos to finish uploading.")
            photos.paths.isEmpty() -> return message("Add at least one photo of the item.")
            !f.matches && f.visibleDamage.isBlank() && f.notes.isBlank() -> return message("Describe what doesn't match the listing.")
        }
        action {
            repo.recordCondition(
                bookingId,
                stage,
                photos.paths,
                ChecklistDto(f.visibleDamage.trim(), f.accessories.toList(), f.identifying.trim(), f.matches, f.notes.trim()),
            )
            message(if (stage == "handover") "Handover recorded." else "Return recorded.")
            _done.value = true
        }
    }
}

// ---------- Claims ----------

val CLAIM_TYPES = listOf(
    "accidental_damage" to "Accidental damage",
    "negligence" to "Negligence",
    "missing_accessory" to "Missing accessory",
    "non_return" to "Item not returned",
    "theft" to "Theft",
    "wear_and_tear" to "Normal wear and tear (not chargeable)",
    "pre_existing" to "Pre-existing damage (not chargeable)",
)

data class ClaimForm(val type: String = "accidental_damage", val description: String = "", val amount: String = "")

@HiltViewModel
class ClaimViewModel @Inject constructor(
    private val repo: BookingRepository,
    uploads: UploadRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    val bookingId = savedState.toRoute<ClaimRoute>().bookingId
    private val _form = MutableStateFlow(ClaimForm())
    val form: StateFlow<ClaimForm> = _form.asStateFlow()
    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()
    val photos = UploadQueue(viewModelScope) { uri: Uri -> uploads.upload(uri, UploadKind.Evidence, bookingId = bookingId) }

    fun update(change: (ClaimForm) -> ClaimForm) = _form.update(change)

    fun submit() {
        val f = _form.value
        val paise = Money.parseRupees(f.amount)
        when {
            f.description.trim().length < 10 -> return message("Describe the problem in at least 10 characters.")
            paise == null || paise <= 0 -> return message("Enter the estimated repair or replacement cost.")
            photos.busy -> return message("Wait for the photos to finish uploading.")
            photos.paths.isEmpty() -> return message("Add photos that show the damage.")
        }
        action {
            repo.raiseClaim(bookingId, f.type, f.description, Money.toInput(paise), photos.paths)
            message("Claim raised. The renter can accept or contest it.")
            _done.value = true
        }
    }
}

@HiltViewModel
class ClaimRespondViewModel @Inject constructor(
    private val repo: BookingRepository,
    uploads: UploadRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    private val route = savedState.toRoute<ClaimRespondRoute>()
    private val _detail = MutableStateFlow<Load<BookingDetailDto>>(Load.Loading)
    val detail: StateFlow<Load<BookingDetailDto>> = _detail.asStateFlow()
    val claimId = route.claimId
    private val _text = MutableStateFlow("")
    val text: StateFlow<String> = _text.asStateFlow()
    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()
    val photos = UploadQueue(viewModelScope) { uri: Uri -> uploads.upload(uri, UploadKind.Evidence, bookingId = route.bookingId) }

    init { load() }

    fun load() = viewModelScope.launch { loadInto(_detail) { repo.detail(route.bookingId) } }

    fun setText(v: String) { _text.value = v.take(3000) }

    fun respond(accept: Boolean) {
        if (!accept && _text.value.isBlank()) return message("Explain why you disagree.")
        if (photos.busy) return message("Wait for the photos to finish uploading.")
        action {
            repo.respondClaim(claimId, accept, _text.value, photos.paths)
            message(if (accept) "You accepted the claim." else "You contested the claim. Rently will review both sides.")
            _done.value = true
        }
    }
}

// ---------- Review ----------

@HiltViewModel
class ReviewViewModel @Inject constructor(private val repo: BookingRepository, savedState: SavedStateHandle) : RentlyViewModel() {
    private val route = savedState.toRoute<ReviewRoute>()
    val type = route.type
    private val _detail = MutableStateFlow<Load<BookingDetailDto>>(Load.Loading)
    val detail: StateFlow<Load<BookingDetailDto>> = _detail.asStateFlow()
    private val _ratings = MutableStateFlow<Map<String, Int>>(emptyMap())
    val ratings: StateFlow<Map<String, Int>> = _ratings.asStateFlow()
    private val _text = MutableStateFlow("")
    val text: StateFlow<String> = _text.asStateFlow()
    private val _done = MutableStateFlow(false)
    val done: StateFlow<Boolean> = _done.asStateFlow()

    init { load() }

    fun load() = viewModelScope.launch { loadInto(_detail) { repo.detail(route.bookingId) } }
    fun rate(key: String, value: Int) = _ratings.update { it + (key to value.coerceIn(1, 5)) }
    fun setText(v: String) { _text.value = v.take(2000) }

    fun submit() {
        val criteria = (_detail.value as? Load.Ready)?.data?.reviewCriteria?.get(type).orEmpty()
        if (criteria.any { it.key !in _ratings.value }) return message("Rate every item before submitting.")
        action {
            repo.review(route.bookingId, type, _ratings.value, _text.value)
            message("Thanks for your review.")
            _done.value = true
        }
    }
}
