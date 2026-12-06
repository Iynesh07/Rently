package com.rently.app.domain

import com.rently.app.core.network.CategoryFieldDto
import com.rently.app.core.util.Dates
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZonedDateTime

class DomainTest {
    @Test fun `search filters build product query`() {
        val f = SearchFilters(
            query = "  camera ",
            category = "cameras",
            minPrice = "200",
            maxPrice = "1,000",
            conditions = setOf("good", "like_new"),
            startDate = LocalDate.of(2027, 1, 10),
            endDate = LocalDate.of(2027, 1, 12),
            radiusKm = 8,
            minOwnerRating = 4,
            withVideo = true,
            sort = SortOption.PriceLow,
        )
        val q = f.toQuery(12.9249, 80.1, page = 2)
        assertEquals("camera", q["q"])
        assertEquals("cameras", q["category"])
        assertEquals("200", q["min_price"])
        assertEquals("1000", q["max_price"])
        assertEquals("good,like_new", q["conditions"])
        assertEquals("2027-01-10", q["start"])
        assertEquals("2027-01-12", q["end"])
        assertEquals("8", q["radius_km"])
        assertEquals("4", q["owner_rating"])
        assertEquals("1", q["video"])
        assertEquals("price_asc", q["sort"])
        assertEquals("2", q["page"])
        assertNull(q["delivery"])
        assertTrue(f.activeCount >= 5)
    }

    @Test fun `filters skip invalid date ranges and location`() {
        val q = SearchFilters(startDate = LocalDate.of(2027, 1, 12), endDate = LocalDate.of(2027, 1, 10)).toQuery(null, null, 1)
        assertNull(q["start"])
        assertNull(q["lat"])
        assertEquals(0, SearchFilters().activeCount)
    }

    @Test fun `rental window validation`() {
        val now = ZonedDateTime.of(2027, 1, 1, 9, 0, 0, 0, Dates.IST)
        val start = now.plusDays(1)
        assertNull(RentalWindow.validate(start, start.plusDays(1), 2, 720, now))
        assertNotNull(RentalWindow.validate(now.plusMinutes(10), start.plusDays(1), 2, 720, now))
        assertNotNull(RentalWindow.validate(start, start.minusHours(1), 2, 720, now))
        assertEquals("The minimum rental is 1 day.", RentalWindow.validate(start, start.plusHours(3), 24, null, now))
        assertEquals("The maximum rental is 2 days.", RentalWindow.validate(start, start.plusDays(3), null, 48, now))
    }

    @Test fun `default window starts tomorrow at 10`() {
        val now = ZonedDateTime.of(2027, 1, 1, 22, 0, 0, 0, Dates.IST)
        val (s, e) = RentalWindow.defaultWindow(now)
        assertEquals(2, s.dayOfMonth)
        assertEquals(10, s.hour)
        assertEquals(s.plusDays(1), e)
    }

    private val fields = listOf(
        CategoryFieldDto("brand", "Brand", "text", required = true),
        CategoryFieldDto("megapixels", "Megapixels", "number"),
        CategoryFieldDto("weather_sealed", "Weather sealed", "boolean"),
        CategoryFieldDto("mounts", "Mounts", "multiselect", options = listOf("EF", "RF")),
        CategoryFieldDto("notes", "Notes", "textarea"),
    )

    @Test fun `details payload types attribute values`() {
        val json = ListingPayloads.details(
            DetailsForm(
                name = " Canon R6 ",
                brand = "Canon",
                attributes = mapOf("megapixels" to "20.1", "weather_sealed" to "true", "mounts" to "EF, RF", "notes" to ""),
                accessories = "Battery, Strap, ",
                ageMonths = "18",
                estimatedValue = "120000",
            ),
            fields,
        )
        assertEquals("Canon R6", json["name"]!!.jsonPrimitive.content)
        assertEquals(JsonNull, json["model"])
        val attrs = json["attributes"]!!.jsonObject
        assertEquals(JsonPrimitive("Canon"), attrs["brand"])
        assertEquals(JsonPrimitive(20.1), attrs["megapixels"])
        assertEquals(JsonPrimitive(true), attrs["weather_sealed"])
        assertEquals(JsonArray(listOf(JsonPrimitive("EF"), JsonPrimitive("RF"))), attrs["mounts"])
        assertFalse("empty values are omitted", attrs.containsKey("notes"))
        assertEquals(2, (json["accessories"] as JsonArray).size)
        assertEquals(JsonPrimitive(18), json["product_age_months"])
        assertEquals("120000", json["estimated_value"]!!.jsonPrimitive.content)
    }

    @Test fun `pickup payload uses either an existing or a new address`() {
        val existing = ListingPayloads.pickup(PickupForm(addressId = "a1", fulfilment = setOf("owner_delivery", "renter_pickup"), deliveryFee = "50"))
        assertEquals("a1", existing["address_id"]!!.jsonPrimitive.content)
        assertEquals(JsonNull, existing["new_address"])
        assertEquals(JsonArray(listOf(JsonPrimitive("owner_delivery"), JsonPrimitive("renter_pickup"))), existing["fulfilment"])

        val created = ListingPayloads.pickup(PickupForm(useNewAddress = true, newAddress = NewAddressForm(addressLine = "7 Gandhi St", localityId = "l1", pincode = "600059")))
        assertEquals(JsonNull, created["address_id"])
        val addr = created["new_address"] as JsonObject
        assertEquals("7 Gandhi St", addr["address_line"]!!.jsonPrimitive.content)
        assertEquals("600059", addr["pincode"]!!.jsonPrimitive.content)
    }

    @Test fun `pricing payload sends every unit`() {
        val json = ListingPayloads.pricing(PricingForm(prices = mapOf("day" to "250"), primaryUnit = "day", minHours = "2", maxHours = "abc"))
        assertEquals("250", json["day"]!!.jsonPrimitive.content)
        assertEquals("", json["hour"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(2), json["min_hours"])
        assertEquals(JsonPrimitive(720), json["max_hours"])
    }
}
