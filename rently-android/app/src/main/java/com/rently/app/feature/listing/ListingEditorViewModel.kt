package com.rently.app.feature.listing

import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.network.ErrorMessages
import com.rently.app.core.network.ListingDetailDto
import com.rently.app.core.network.ListingDraftDto
import com.rently.app.core.util.Money
import com.rently.app.core.util.editText
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.data.CatalogRepository
import com.rently.app.data.ListingRepository
import com.rently.app.data.UploadKind
import com.rently.app.data.UploadRepository
import com.rently.app.domain.DepositForm
import com.rently.app.domain.DetailsForm
import com.rently.app.domain.ListingPayloads
import com.rently.app.domain.NewAddressForm
import com.rently.app.domain.PickupForm
import com.rently.app.domain.PricingForm
import com.rently.app.feature.common.UploadQueue
import com.rently.app.navigation.ListingEditorRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate
import javax.inject.Inject

data class EditorForms(
    val details: DetailsForm = DetailsForm(),
    val condition: String = "good",
    val existingDamage: String = "",
    val pricing: PricingForm = PricingForm(),
    val deposit: DepositForm = DepositForm(),
    val pickup: PickupForm = PickupForm(),
    val description: String = "",
)

@HiltViewModel
class ListingEditorViewModel @Inject constructor(
    private val repo: ListingRepository,
    private val catalog: CatalogRepository,
    uploads: UploadRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    val id: String = savedState.toRoute<ListingEditorRoute>().id

    private val _listing = MutableStateFlow<Load<ListingDetailDto>>(Load.Loading)
    val listing: StateFlow<Load<ListingDetailDto>> = _listing.asStateFlow()

    private val _forms = MutableStateFlow(EditorForms())
    val forms: StateFlow<EditorForms> = _forms.asStateFlow()

    private val _suggestion = MutableStateFlow<ListingDraftDto?>(null)
    val suggestion: StateFlow<ListingDraftDto?> = _suggestion.asStateFlow()

    private val _working = MutableStateFlow<String?>(null)
    /** Which section is saving or which AI task is running. */
    val working: StateFlow<String?> = _working.asStateFlow()

    private val _closed = MutableStateFlow(false)
    val closed: StateFlow<Boolean> = _closed.asStateFlow()

    val config: StateFlow<ConfigDto?> = catalog.config

    val photos = UploadQueue(viewModelScope, max = 30, onUploaded = { refreshQuietly() }) { uri: Uri ->
        uploads.upload(uri, UploadKind.ProductImage, productId = id)
    }
    val spinFrames = UploadQueue(viewModelScope, max = 36, onUploaded = { refreshQuietly() }) { uri: Uri ->
        uploads.upload(uri, UploadKind.ProductImage, productId = id, spin = true)
    }
    val videos = UploadQueue(viewModelScope, max = 3, onUploaded = { refreshQuietly() }) { uri: Uri ->
        uploads.upload(uri, UploadKind.ProductVideo, productId = id)
    }

    private var renderPoll: Job? = null

    init {
        viewModelScope.launch { runCatching { catalog.loadConfig() } }
        load()
    }

    fun load() {
        viewModelScope.launch {
            loadInto(_listing) { repo.get(id) }
            (_listing.value as? Load.Ready)?.data?.let { resetForms(it) }
            pollRendersIfNeeded()
        }
    }

    private fun refreshQuietly() {
        viewModelScope.launch {
            runCatching { repo.get(id) }.onSuccess { _listing.value = Load.Ready(it); pollRendersIfNeeded() }
        }
    }

    private fun resetForms(l: ListingDetailDto) {
        val p = l.product
        val attrs = l.attributes.associate { it.attributeKey to it.attributeValue.editText() }
        val units = l.category?.pricingUnits ?: listOf("day")
        _forms.value = EditorForms(
            details = DetailsForm(
                name = p.name.orEmpty(),
                brand = p.brand.orEmpty(),
                model = p.model.orEmpty(),
                attributes = attrs,
                accessories = p.accessories.joinToString(", "),
                ageMonths = p.productAgeMonths?.toString().orEmpty(),
                originalValue = Money.toInput(p.originalValuePaise),
                estimatedValue = Money.toInput(p.estimatedValuePaise),
            ),
            condition = p.condition ?: "good",
            existingDamage = p.existingDamage.orEmpty(),
            pricing = PricingForm(
                prices = mapOf(
                    "hour" to Money.toInput(p.priceHourPaise),
                    "day" to Money.toInput(p.priceDayPaise),
                    "week" to Money.toInput(p.priceWeekPaise),
                    "month" to Money.toInput(p.priceMonthPaise),
                ),
                primaryUnit = p.rentalUnit?.takeIf { it in units } ?: units.firstOrNull { it == "day" } ?: units.first(),
                minHours = (p.minDurationHours ?: 1).toString(),
                maxHours = (p.maxDurationHours ?: 720).toString(),
                lateFee = Money.toInput(p.lateFeePerDayPaise),
            ),
            deposit = DepositForm(
                deposit = Money.toInput(p.securityDepositPaise),
                cleaningFee = Money.toInput(p.cleaningFeePaise),
                cleaningResponsibility = p.cleaningResponsibility ?: "owner",
            ),
            pickup = PickupForm(
                addressId = p.locationId ?: l.addresses.firstOrNull { it.isDefault }?.id ?: l.addresses.firstOrNull()?.id,
                useNewAddress = l.addresses.isEmpty(),
                newAddress = NewAddressForm(localityId = catalog.config.value?.localities?.firstOrNull { it.isEnabled }?.id),
                fulfilment = p.fulfilmentOptions.toSet().ifEmpty { setOf("renter_pickup") },
                deliveryFee = Money.toInput(p.deliveryFeePaise),
                cancellationPolicy = p.cancellationPolicy ?: "moderate",
            ),
            description = p.description.orEmpty(),
        )
    }

    fun edit(change: (EditorForms) -> EditorForms) = _forms.update(change)

    private fun save(section: String, data: JsonObject, success: String) {
        if (_working.value != null) return
        viewModelScope.launch {
            _working.value = section
            try {
                repo.update(id, section, data)
                val fresh = repo.get(id)
                _listing.value = Load.Ready(fresh)
                message(success)
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                message(ErrorMessages.from(e))
            } finally {
                _working.value = null
            }
        }
    }

    private fun current(): ListingDetailDto? = (_listing.value as? Load.Ready)?.data

    fun setCategory(categoryId: String) = save("category", ListingPayloads.category(categoryId), "Category saved.")

    fun saveDetails() {
        val fields = current()?.fields.orEmpty()
        val missing = fields.filter { it.required && it.key !in setOf("brand", "model") && _forms.value.details.attributes[it.key].isNullOrBlank() }
        if (_forms.value.details.name.trim().length < 3) return message("Give the item a name (at least 3 characters).")
        if (missing.isNotEmpty()) return message("Fill in: ${missing.joinToString { it.label }}")
        save("details", ListingPayloads.details(_forms.value.details, fields), "Details saved.")
    }

    fun saveCondition() = save("condition", ListingPayloads.condition(_forms.value.condition, _forms.value.existingDamage), "Condition saved.")

    fun savePricing() {
        val f = _forms.value.pricing
        if (Money.parseRupees(f.prices[f.primaryUnit].orEmpty()) == null) return message("Set a price for the main unit.")
        save("pricing", ListingPayloads.pricing(f), "Pricing saved.")
    }

    fun saveDeposit() = save("deposit", ListingPayloads.deposit(_forms.value.deposit), "Deposit saved.")

    fun savePickup() {
        val f = _forms.value.pickup
        if (f.fulfilment.isEmpty()) return message("Choose at least one handover option.")
        if (f.useNewAddress || f.addressId == null) {
            val a = f.newAddress
            if (a.addressLine.trim().length < 5) return message("Enter the street address.")
            if (a.localityId == null) return message("Choose a neighbourhood.")
            if (!Regex("^[1-9][0-9]{5}$").matches(a.pincode.trim())) return message("Enter a 6-digit PIN code.")
        }
        save("pickup", ListingPayloads.pickup(f), "Pickup details saved.")
    }

    fun saveDescription() = save("description", ListingPayloads.description(_forms.value.description), "Description saved.")

    fun analyze() = ai("analyze") {
        val draft = repo.analyze(id)
        _suggestion.value = draft
    }

    fun applySuggestion() {
        val s = _suggestion.value ?: return
        _forms.update { f ->
            val attrs = f.details.attributes.toMutableMap()
            s.attributes.forEach { (k, v) ->
                val text = v.value.editText()
                if (text.isNotBlank() && attrs[k].isNullOrBlank() && v.confidence != "low") attrs[k] = text
            }
            f.copy(
                details = f.details.copy(
                    name = f.details.name.ifBlank { s.productName.orEmpty() },
                    brand = f.details.brand.ifBlank { s.brand.orEmpty() },
                    model = f.details.model.ifBlank { s.model.orEmpty() },
                    attributes = attrs,
                ),
                condition = s.conditionSuggestion ?: f.condition,
                existingDamage = f.existingDamage.ifBlank { s.visibleDefects.joinToString("; ") },
            )
        }
        _suggestion.value = null
        message("Suggestions added. Check every field, then save.")
    }

    fun dismissSuggestion() { _suggestion.value = null }

    fun generateDescription() = ai("describe") {
        val text = repo.describe(id)
        _forms.update { it.copy(description = text) }
        message("Draft written. Edit it and save.")
    }

    private fun ai(task: String, block: suspend () -> Unit) {
        if (_working.value != null) return
        viewModelScope.launch {
            _working.value = task
            try { block() } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                message(ErrorMessages.from(e))
            } finally { _working.value = null }
        }
    }

    fun removeMedia(mediaId: String) = action { repo.removeMedia(id, mediaId); refreshQuietly() }

    fun addBlock(start: LocalDate, end: LocalDate, status: String, note: String) = action("Dates blocked.") {
        repo.addBlock(id, start.toString(), end.toString(), status, note)
        refreshQuietly()
    }

    fun removeBlock(blockId: String) = action { repo.removeBlock(id, blockId); refreshQuietly() }

    fun render(templateId: String) = action("Video queued. It usually takes a minute.") {
        repo.render(id, templateId)
        refreshQuietly()
    }

    fun retryRender(jobId: String) = action { repo.retryRender(jobId); refreshQuietly() }

    private fun pollRendersIfNeeded() {
        val active = current()?.renderJobs?.any { it.status in setOf("queued", "rendering", "processing", "pending") } == true
        if (!active || renderPoll?.isActive == true) return
        renderPoll = viewModelScope.launch {
            while (isActive) {
                delay(3_000)
                val fresh = runCatching { repo.get(id) }.getOrNull() ?: continue
                _listing.value = Load.Ready(fresh)
                if (fresh.renderJobs.none { it.status in setOf("queued", "rendering", "processing", "pending") }) break
            }
        }
    }

    fun submit() = action {
        val status = repo.submit(id)
        refreshQuietly()
        message(if (status == "published") "Your listing is live." else "Submitted for review. We'll notify you when it's live.")
    }

    fun setPaused(paused: Boolean) = action(if (paused) "Listing paused." else "Listing is live again.") {
        repo.pause(id, paused)
        refreshQuietly()
    }

    fun delete() = action("Draft deleted.") {
        repo.delete(id)
        _closed.value = true
    }
}
