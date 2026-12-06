package com.rently.app.feature.booking

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import com.rently.app.core.network.ErrorMessages
import com.rently.app.core.network.ProductDetailDto
import com.rently.app.core.network.QuoteDto
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.data.BookingRepository
import com.rently.app.data.CatalogRepository
import com.rently.app.domain.RentalWindow
import com.rently.app.navigation.RequestRoute
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import javax.inject.Inject

data class RequestForm(
    val start: ZonedDateTime,
    val end: ZonedDateTime,
    val fulfilment: String = "renter_pickup",
    val note: String = "",
)

sealed interface QuoteState {
    data object Idle : QuoteState
    data object Loading : QuoteState
    data class Ready(val quote: QuoteDto) : QuoteState
    data class Invalid(val message: String) : QuoteState
}

@HiltViewModel
class RequestViewModel @Inject constructor(
    private val catalog: CatalogRepository,
    private val bookings: BookingRepository,
    savedState: SavedStateHandle,
) : RentlyViewModel() {
    private val productId = savedState.toRoute<RequestRoute>().productId

    private val _product = MutableStateFlow<Load<ProductDetailDto>>(Load.Loading)
    val product: StateFlow<Load<ProductDetailDto>> = _product.asStateFlow()

    private val _form = MutableStateFlow(RentalWindow.defaultWindow().let { (s, e) -> RequestForm(s, e) })
    val form: StateFlow<RequestForm> = _form.asStateFlow()

    private val _quote = MutableStateFlow<QuoteState>(QuoteState.Idle)
    val quote: StateFlow<QuoteState> = _quote.asStateFlow()

    private val _created = MutableStateFlow<String?>(null)
    val created: StateFlow<String?> = _created.asStateFlow()

    private var quoteJob: Job? = null

    init { load() }

    fun load() {
        viewModelScope.launch {
            loadInto(_product) { catalog.product(productId, null, null) }
            (_product.value as? Load.Ready)?.data?.let { d ->
                val options = d.product.fulfilmentOptions
                if (options.isNotEmpty() && _form.value.fulfilment !in options) _form.update { it.copy(fulfilment = options.first()) }
                val minH = d.product.minDurationHours ?: 0
                if (minH > 24) _form.update { it.copy(end = it.start.plusHours(minH.toLong())) }
            }
            requote()
        }
    }

    fun setStartDate(date: LocalDate) = updateWindow { f ->
        val start = RentalWindow.at(date, f.start.toLocalTime())
        val length = java.time.Duration.between(f.start, f.end)
        f.copy(start = start, end = if (f.end.isAfter(start)) f.end else start.plus(length))
    }
    fun setStartTime(time: LocalTime) = updateWindow { f -> f.copy(start = RentalWindow.at(f.start.toLocalDate(), time)) }
    fun setEndDate(date: LocalDate) = updateWindow { f -> f.copy(end = RentalWindow.at(date, f.end.toLocalTime())) }
    fun setEndTime(time: LocalTime) = updateWindow { f -> f.copy(end = RentalWindow.at(f.end.toLocalDate(), time)) }
    fun setFulfilment(value: String) = updateWindow { it.copy(fulfilment = value) }
    fun setNote(value: String) = _form.update { it.copy(note = value.take(1000)) }

    private fun updateWindow(change: (RequestForm) -> RequestForm) {
        _form.update(change)
        requote()
    }

    private fun requote() {
        quoteJob?.cancel()
        val d = (_product.value as? Load.Ready)?.data ?: return
        val f = _form.value
        RentalWindow.validate(f.start, f.end, d.product.minDurationHours, d.product.maxDurationHours)?.let {
            _quote.value = QuoteState.Invalid(it)
            return
        }
        quoteJob = viewModelScope.launch {
            _quote.value = QuoteState.Loading
            delay(250)
            _quote.value = try {
                QuoteState.Ready(catalog.quote(productId, f.start, f.end, f.fulfilment))
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                QuoteState.Invalid(ErrorMessages.from(e))
            }
        }
    }

    fun submit() {
        val q = (_quote.value as? QuoteState.Ready)?.quote
        if (q == null || !q.available) {
            message("Choose available dates first.")
            return
        }
        val f = _form.value
        action {
            val result = bookings.request(productId, f.start, f.end, f.fulfilment, f.note)
            _created.value = result.bookingId
        }
    }
}
