package com.rently.app.domain

/** Booking statuses come from the server state machine; the client only labels them. */
object BookingStatus {
    enum class Tone { Neutral, Info, Success, Warning, Danger }

    fun label(status: String): String = when (status) {
        "REQUESTED" -> "Requested"
        "OWNER_ACCEPTED" -> "Accepted, awaiting payment"
        "PAYMENT_PENDING" -> "Payment pending"
        "CONFIRMED" -> "Confirmed"
        "HANDOVER_PENDING" -> "Handover in progress"
        "ACTIVE" -> "Active rental"
        "RETURN_REQUESTED" -> "Return in progress"
        "RETURN_INSPECTION" -> "Return inspection"
        "DISPUTE_OPEN" -> "Claim open"
        "COMPLETED" -> "Completed"
        "CANCELLED" -> "Cancelled"
        "REFUND_PENDING" -> "Refund pending"
        "REFUNDED" -> "Refunded"
        else -> status.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
    }

    fun tone(status: String): Tone = when (status) {
        "REQUESTED", "OWNER_ACCEPTED", "PAYMENT_PENDING" -> Tone.Warning
        "CONFIRMED", "HANDOVER_PENDING", "ACTIVE", "RETURN_REQUESTED", "RETURN_INSPECTION" -> Tone.Info
        "COMPLETED", "REFUNDED" -> Tone.Success
        "DISPUTE_OPEN", "CANCELLED" -> Tone.Danger
        else -> Tone.Neutral
    }

    fun fulfilmentLabel(method: String): String = when (method) {
        "renter_pickup" -> "Pick up from owner"
        "owner_delivery" -> "Owner delivers"
        "platform_delivery" -> "Rently delivery"
        "partner_delivery" -> "Partner delivery"
        else -> method
    }

    val isOpen: (String) -> Boolean = { it !in setOf("COMPLETED", "CANCELLED", "REFUNDED") }
}

enum class ActionKind { Accept, Decline, Cancel, Pay, RecordHandover, RecordReturn, InspectReturn, RespondClaim, WithdrawClaim, Appeal, Review }

data class BookingActionUi(
    val key: String,
    val kind: ActionKind,
    val label: String,
    val primary: Boolean = false,
    val destructive: Boolean = false,
    val reviewType: String? = null,
)

/**
 * Maps the server-decided action keys (GET /bookings/{id} -> actions) to buttons. Unknown keys are ignored so an
 * older app never shows an action it cannot perform. Every action is re-validated by the server.
 */
object BookingActions {
    fun map(keys: List<String>, party: String?): List<BookingActionUi> = keys.mapNotNull { key ->
        when {
            key == "accept" -> BookingActionUi(key, ActionKind.Accept, "Accept request", primary = true)
            key == "decline" -> BookingActionUi(key, ActionKind.Decline, "Decline", destructive = true)
            key == "cancel" -> BookingActionUi(key, ActionKind.Cancel, "Cancel booking", destructive = true)
            key == "pay" -> BookingActionUi(key, ActionKind.Pay, "Pay and confirm", primary = true)
            key == "continue_payment" -> BookingActionUi(key, ActionKind.Pay, "Continue payment", primary = true)
            key == "record_handover" -> BookingActionUi(
                key, ActionKind.RecordHandover,
                if (party == "owner") "Record handover condition" else "Confirm pickup condition", primary = true,
            )
            key == "record_return" -> BookingActionUi(
                key, ActionKind.RecordReturn,
                if (party == "owner") "Record returned condition" else "Record return condition", primary = true,
            )
            key == "inspect_return" -> BookingActionUi(key, ActionKind.InspectReturn, "Inspect the return", primary = true)
            key == "respond_claim" -> BookingActionUi(key, ActionKind.RespondClaim, "Respond to claim", primary = true)
            key == "withdraw_claim" -> BookingActionUi(key, ActionKind.WithdrawClaim, "Withdraw claim", destructive = true)
            key == "appeal" -> BookingActionUi(key, ActionKind.Appeal, "Appeal this decision")
            key.startsWith("review:") -> {
                val type = key.removePrefix("review:")
                val label = when (type) {
                    "renter_to_owner" -> "Review the owner"
                    "owner_to_renter" -> "Review the renter"
                    "product" -> "Review the item"
                    else -> return@mapNotNull null
                }
                BookingActionUi(key, ActionKind.Review, label, reviewType = type)
            }
            else -> null
        }
    }
}
