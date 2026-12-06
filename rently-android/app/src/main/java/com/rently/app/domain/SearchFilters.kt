package com.rently.app.domain

import com.rently.app.core.util.Money
import java.time.LocalDate

enum class SortOption(val apiValue: String, val label: String) {
    Recommended("recommended", "Recommended"),
    Nearest("nearest", "Nearest"),
    PriceLow("price_asc", "Price: low to high"),
    Rating("rating", "Top rated"),
    Recent("recent", "Newest"),
}

/** Search and filter state. Converted to GET /products query parameters; prices are entered in rupees. */
data class SearchFilters(
    val query: String = "",
    val category: String? = null,
    val minPrice: String = "",
    val maxPrice: String = "",
    val conditions: Set<String> = emptySet(),
    val startDate: LocalDate? = null,
    val endDate: LocalDate? = null,
    val radiusKm: Int = 5,
    val minOwnerRating: Int? = null,
    val minProductRating: Int? = null,
    val withVideo: Boolean = false,
    val delivery: Boolean = false,
    val sort: SortOption = SortOption.Recommended,
) {
    val activeCount: Int
        get() = listOf(
            minPrice.isNotBlank() || maxPrice.isNotBlank(),
            conditions.isNotEmpty(),
            startDate != null && endDate != null,
            radiusKm != 5,
            minOwnerRating != null,
            minProductRating != null,
            withVideo,
            delivery,
        ).count { it }

    fun toQuery(lat: Double?, lng: Double?, page: Int, pageSize: Int = 20): Map<String, String> = buildMap {
        if (lat != null && lng != null) {
            put("lat", lat.toString())
            put("lng", lng.toString())
            put("radius_km", radiusKm.toString())
        }
        query.trim().takeIf { it.isNotEmpty() }?.let { put("q", it.take(80)) }
        category?.let { put("category", it) }
        Money.parseRupees(minPrice)?.let { put("min_price", Money.toInput(it)) }
        Money.parseRupees(maxPrice)?.let { put("max_price", Money.toInput(it)) }
        if (conditions.isNotEmpty()) put("conditions", conditions.sorted().joinToString(","))
        if (startDate != null && endDate != null && endDate.isAfter(startDate)) {
            put("start", startDate.toString())
            put("end", endDate.toString())
        }
        minOwnerRating?.let { put("owner_rating", it.toString()) }
        minProductRating?.let { put("product_rating", it.toString()) }
        if (withVideo) put("video", "1")
        if (delivery) put("delivery", "1")
        put("sort", sort.apiValue)
        put("page", page.toString())
        put("page_size", pageSize.toString())
    }
}
