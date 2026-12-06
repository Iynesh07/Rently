package com.rently.app.domain

import com.rently.app.core.network.CategoryFieldDto
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/** Owner-entered listing data, kept as text while editing. Money is entered in rupees. */
data class DetailsForm(
    val name: String = "",
    val brand: String = "",
    val model: String = "",
    val attributes: Map<String, String> = emptyMap(),
    val accessories: String = "",
    val ageMonths: String = "",
    val originalValue: String = "",
    val estimatedValue: String = "",
)

data class PricingForm(
    val prices: Map<String, String> = emptyMap(),
    val primaryUnit: String = "day",
    val minHours: String = "1",
    val maxHours: String = "720",
    val lateFee: String = "",
)

data class DepositForm(val deposit: String = "", val cleaningFee: String = "", val cleaningResponsibility: String = "owner")

data class NewAddressForm(
    val label: String = "Home",
    val addressLine: String = "",
    val landmark: String = "",
    val localityId: String? = null,
    val pincode: String = "",
)

data class PickupForm(
    val addressId: String? = null,
    val useNewAddress: Boolean = false,
    val newAddress: NewAddressForm = NewAddressForm(),
    val fulfilment: Set<String> = setOf("renter_pickup"),
    val deliveryFee: String = "",
    val cancellationPolicy: String = "moderate",
)

/** Builds PATCH /listings/{id} section payloads. Keys are snake_case; the server maps them to its schema. */
object ListingPayloads {

    fun attributeValue(field: CategoryFieldDto, text: String): JsonElement? {
        val t = text.trim()
        if (t.isEmpty()) return null
        return when (field.type) {
            "number" -> t.toDoubleOrNull()?.let { if (it % 1.0 == 0.0) JsonPrimitive(it.toLong()) else JsonPrimitive(it) } ?: JsonPrimitive(t)
            "boolean" -> JsonPrimitive(t.equals("yes", true) || t.equals("true", true))
            "multiselect" -> JsonArray(t.split(",").map { it.trim() }.filter { it.isNotEmpty() }.map(::JsonPrimitive))
            else -> JsonPrimitive(t)
        }
    }

    fun details(form: DetailsForm, fields: List<CategoryFieldDto>): JsonObject = buildJsonObject {
        put("name", form.name.trim())
        put("brand", form.brand.trim().ifEmpty { null })
        put("model", form.model.trim().ifEmpty { null })
        putJsonObject("attributes") {
            fields.forEach { f ->
                // Brand and model are top-level columns but also category attributes.
                val text = when (f.key) {
                    "brand" -> form.attributes[f.key]?.ifBlank { null } ?: form.brand
                    "model" -> form.attributes[f.key]?.ifBlank { null } ?: form.model
                    else -> form.attributes[f.key].orEmpty()
                }
                attributeValue(f, text)?.let { put(f.key, it) }
            }
        }
        putJsonArray("accessories") { form.accessories.split(",").map { it.trim() }.filter { it.isNotEmpty() }.take(20).forEach { add(JsonPrimitive(it)) } }
        put("product_age_months", form.ageMonths.trim().toIntOrNull()?.let(::JsonPrimitive) ?: JsonNull)
        put("original_value", form.originalValue.trim())
        put("estimated_value", form.estimatedValue.trim())
    }

    fun condition(condition: String, existingDamage: String): JsonObject = buildJsonObject {
        put("condition", condition)
        put("existing_damage", existingDamage.trim())
    }

    fun pricing(form: PricingForm): JsonObject = buildJsonObject {
        listOf("hour", "day", "week", "month").forEach { unit -> put(unit, form.prices[unit].orEmpty().trim()) }
        put("primary_unit", form.primaryUnit)
        put("min_hours", form.minHours.trim().toIntOrNull() ?: 1)
        put("max_hours", form.maxHours.trim().toIntOrNull() ?: 720)
        put("late_fee", form.lateFee.trim())
    }

    fun deposit(form: DepositForm): JsonObject = buildJsonObject {
        put("deposit", form.deposit.trim())
        put("cleaning_fee", form.cleaningFee.trim())
        put("cleaning_responsibility", form.cleaningResponsibility)
    }

    fun pickup(form: PickupForm): JsonObject = buildJsonObject {
        if (form.useNewAddress || form.addressId == null) {
            put("address_id", JsonNull)
            putJsonObject("new_address") {
                put("label", form.newAddress.label.trim().ifEmpty { "Home" })
                put("address_line", form.newAddress.addressLine.trim())
                put("landmark", form.newAddress.landmark.trim().ifEmpty { null })
                put("locality_id", form.newAddress.localityId)
                put("pincode", form.newAddress.pincode.trim())
                put("lat", JsonNull)
                put("lng", JsonNull)
            }
        } else {
            put("address_id", form.addressId)
            put("new_address", JsonNull)
        }
        putJsonArray("fulfilment") { form.fulfilment.sorted().forEach { add(JsonPrimitive(it)) } }
        put("delivery_fee", form.deliveryFee.trim())
        put("cancellation_policy", form.cancellationPolicy)
    }

    fun description(text: String): JsonObject = buildJsonObject { put("description", text.trim()) }

    fun category(id: String): JsonObject = buildJsonObject { put("category_id", id) }
}
