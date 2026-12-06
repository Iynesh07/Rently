package com.rently.app.core.network

import com.rently.app.core.util.displayText
import com.rently.app.core.util.string
import com.rently.app.domain.BookingActions
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Decodes real responses captured from the Rently backend to guard the wire contract. */
class ApiContractTest {
    private fun read(name: String): String =
        requireNotNull(javaClass.classLoader!!.getResourceAsStream("api/$name.json")) { "missing $name" }.bufferedReader().readText()

    private inline fun <reified T> decode(name: String): T = RentlyJson.decodeFromString(read(name))

    @Test fun config() {
        val c = decode<ConfigDto>("config")
        assertTrue(c.categories.isNotEmpty())
        val bikes = c.categories.first { it.slug == "bicycles" }
        assertTrue(bikes.fields.any { it.key == "wheel_size" && it.options.contains("700c") })
        assertTrue(c.localities.any { it.isEnabled && it.lat != null })
        assertTrue(c.payment.sandbox)
        assertEquals(4, c.videoTemplates.size)
        assertEquals("Like new", c.conditions["like_new"])
    }

    @Test fun productsPage() {
        val page = decode<PageDto<ProductSummaryDto>>("products")
        assertTrue(page.hasMore)
        val first = page.items.first()
        assertEquals("day", first.rentalUnit)
        assertNotNull(first.primaryImageUrl)
        assertTrue(first.fulfilmentOptions.contains("renter_pickup"))
    }

    @Test fun productDetail() {
        val d = decode<ProductDetailDto>("product")
        assertEquals("Btwin", d.product.brand)
        assertEquals(250000L, d.product.securityDepositPaise)
        assertEquals("700c", d.attributes.first { it.key == "wheel_size" }.value.displayText())
        assertEquals(4.0, d.productReviews.first().criteria!!["product_accuracy"]!!, 0.0)
        assertFalse(d.isOwner)
    }

    @Test fun bookingDetail() {
        val b = decode<BookingDetailDto>("booking")
        assertEquals("renter", b.party)
        assertEquals(3, b.booking.lines.size)
        assertTrue(b.booking.lines.first { it.key == "deposit" }.refundable)
        assertTrue(b.history.isNotEmpty())
        assertEquals(emptyList<Any>(), BookingActions.map(b.actions, b.party))
    }

    @Test fun bookingsListAndOthers() {
        val list = decode<PageDto<BookingSummaryDto>>("bookings")
        assertTrue(list.items.all { it.productName.isNotBlank() })
        val listing = decode<ListingDetailDto>("listing")
        assertEquals(listOf("hour", "day", "week"), listing.category!!.pricingUnits)
        assertTrue(listing.fields.first { it.key == "frame_size" }.question!!.isNotBlank())
        val me = decode<MeDto>("me")
        assertTrue(me.phoneVerified)
        assertEquals(1.0, me.renterReputation!!.onTimeReturnRate!!, 0.0)
        val notifications = decode<PageDto<NotificationDto>>("notifications")
        assertTrue(notifications.items.first().link!!.startsWith("/bookings/"))
        val dashboard = decode<DashboardDto>("dashboard")
        assertEquals(2, dashboard.owner.listings.published)
        val session = decode<SessionDto>("session")
        assertEquals("test-access-token", session.accessToken)
        decode<PublicUserDto>("user")
        decode<MessagesDto>("messages")
    }

    @Test fun checklistKeysFromEitherCase() {
        val camel = RentlyJson.parseToJsonElement("""{"visibleDamage":"scratch"}""") as kotlinx.serialization.json.JsonObject
        val snake = RentlyJson.parseToJsonElement("""{"visible_damage":"dent"}""") as kotlinx.serialization.json.JsonObject
        assertEquals("scratch", camel.string("visibleDamage", "visible_damage"))
        assertEquals("dent", snake.string("visibleDamage", "visible_damage"))
    }
}
