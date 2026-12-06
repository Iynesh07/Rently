package com.rently.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BookingActionsTest {
    @Test fun `maps server actions to buttons in order`() {
        val ui = BookingActions.map(listOf("accept", "decline"), "owner")
        assertEquals(listOf(ActionKind.Accept, ActionKind.Decline), ui.map { it.kind })
        assertTrue(ui[0].primary)
        assertTrue(ui[1].destructive)
    }

    @Test fun `ignores unknown actions from newer servers`() {
        val ui = BookingActions.map(listOf("teleport", "cancel", "review:alien"), "renter")
        assertEquals(listOf("cancel"), ui.map { it.key })
    }

    @Test fun `labels depend on the party`() {
        assertEquals("Record handover condition", BookingActions.map(listOf("record_handover"), "owner").single().label)
        assertEquals("Confirm pickup condition", BookingActions.map(listOf("record_handover"), "renter").single().label)
    }

    @Test fun `review actions carry their type`() {
        val ui = BookingActions.map(listOf("review:renter_to_owner", "review:product"), "renter")
        assertEquals(listOf("renter_to_owner", "product"), ui.map { it.reviewType })
        assertTrue(ui.all { it.kind == ActionKind.Review })
    }

    @Test fun `pay and continue payment both open checkout`() {
        val ui = BookingActions.map(listOf("pay", "continue_payment"), "renter")
        assertTrue(ui.all { it.kind == ActionKind.Pay })
    }

    @Test fun `status labels and tones`() {
        assertEquals("Active rental", BookingStatus.label("ACTIVE"))
        assertEquals(BookingStatus.Tone.Danger, BookingStatus.tone("DISPUTE_OPEN"))
        assertEquals(BookingStatus.Tone.Success, BookingStatus.tone("COMPLETED"))
        assertEquals("Some new status", BookingStatus.label("SOME_NEW_STATUS"))
        assertEquals(false, BookingStatus.isOpen("REFUNDED"))
    }
}
