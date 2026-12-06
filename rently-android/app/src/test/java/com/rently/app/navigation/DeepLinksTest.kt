package com.rently.app.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DeepLinksTest {
    private val id = "50b84a3a-206f-4a8d-af8a-a7681eaeda59"

    @Test fun `maps backend notification links to routes`() {
        assertEquals(BookingRoute(id), DeepLinks.routeFor("/bookings/$id"))
        assertEquals(BookingRoute(id), DeepLinks.routeFor("/bookings/$id#chat"))
        assertEquals(BookingRoute(id), DeepLinks.routeFor("/bookings/$id/handover"))
        assertEquals(ProductRoute(id), DeepLinks.routeFor("/products/$id"))
        assertEquals(UserRoute(id), DeepLinks.routeFor("/users/$id"))
        assertEquals(ListingEditorRoute(id), DeepLinks.routeFor("/lend/listings/$id"))
        assertEquals(BookingsRoute, DeepLinks.routeFor("/bookings"))
        assertEquals(NotificationsRoute, DeepLinks.routeFor("/notifications"))
    }

    @Test fun `ignores admin and unknown links`() {
        assertNull(DeepLinks.routeFor("/admin/disputes/$id"))
        assertNull(DeepLinks.routeFor(null))
        assertNull(DeepLinks.routeFor(""))
        assertNull(DeepLinks.routeFor("/products/not-a-uuid"))
    }
}
