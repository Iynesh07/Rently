package com.rently.app.navigation

import kotlinx.serialization.Serializable

// Type-safe navigation routes.

@Serializable data object HomeRoute
@Serializable data class ExploreRoute(val query: String? = null, val category: String? = null)
@Serializable data object BookingsRoute
@Serializable data object LendRoute
@Serializable data object ProfileRoute

@Serializable data class AuthRoute(val mode: String = "login")
@Serializable data class ProductRoute(val id: String)
@Serializable data class UserRoute(val id: String)
@Serializable data class RequestRoute(val productId: String)
@Serializable data class BookingRoute(val id: String)
@Serializable data class CheckoutRoute(val bookingId: String)
@Serializable data class ConditionRoute(val bookingId: String, val stage: String)
@Serializable data class ClaimRoute(val bookingId: String)
@Serializable data class ClaimRespondRoute(val bookingId: String, val claimId: String)
@Serializable data class ReviewRoute(val bookingId: String, val type: String)
@Serializable data class ChatRoute(val bookingId: String, val title: String)
@Serializable data class ListingEditorRoute(val id: String)
@Serializable data object NotificationsRoute
@Serializable data object EditProfileRoute
@Serializable data object VerificationRoute
@Serializable data object BusinessRoute
@Serializable data object SavedRoute
@Serializable data object SettingsRoute

/** Maps backend links ("/bookings/{id}", "/products/{id}", "/listings/{id}/edit") to routes. */
object DeepLinks {
    private val uuid = Regex("[0-9a-fA-F-]{36}")

    fun routeFor(link: String?): Any? {
        if (link.isNullOrBlank()) return null
        val path = link.substringBefore('#').substringBefore('?').trim('/')
        val parts = path.split('/')
        val id = parts.firstOrNull { uuid.matches(it) }
        return when (parts.firstOrNull()) {
            "bookings" -> id?.let { BookingRoute(it) } ?: BookingsRoute
            "products" -> id?.let { ProductRoute(it) }
            "users" -> id?.let { UserRoute(it) }
            "listings", "lend" -> id?.let { ListingEditorRoute(it) } ?: LendRoute
            "profile" -> ProfileRoute
            "notifications" -> NotificationsRoute
            else -> null
        }
    }
}
