package com.rently.app.core.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MoneyTest {
    @Test fun `formats paise with Indian digit grouping`() {
        assertEquals("₹250", Money.format(25000L))
        assertEquals("₹1,200", Money.format(120000L))
        assertEquals("₹1,20,000", Money.format(12000000L))
        assertEquals("₹1,23,45,678.90", Money.format(1234567890L))
        assertEquals("₹0.05", Money.format(5L))
        assertEquals("-₹600", Money.format(-60000L))
        assertEquals("—", Money.format(null as Long?))
    }

    @Test fun `groups thousands lakhs and crores`() {
        assertEquals("999", Money.groupIndian(999))
        assertEquals("1,000", Money.groupIndian(1000))
        assertEquals("10,00,000", Money.groupIndian(1_000_000))
        assertEquals("1,00,00,000", Money.groupIndian(10_000_000))
    }

    @Test fun `parses rupee input to paise`() {
        assertEquals(125050L, Money.parseRupees("1,250.5"))
        assertEquals(25000L, Money.parseRupees(" ₹250 "))
        assertEquals(1L, Money.parseRupees("0.01"))
        assertNull(Money.parseRupees(""))
        assertNull(Money.parseRupees("-5"))
        assertNull(Money.parseRupees("12.345"))
        assertNull(Money.parseRupees("abc"))
    }

    @Test fun `round trips input text`() {
        assertEquals("1250.50", Money.toInput(125050))
        assertEquals("250", Money.toInput(25000))
        assertEquals("", Money.toInput(null))
        assertEquals(125050L, Money.parseRupees(Money.toInput(125050)))
    }

    @Test fun `shows price per unit`() {
        assertEquals("₹250 / day", Money.perUnit(25000, "day"))
        assertEquals("₹60 / hour", Money.perUnit(6000, "hour"))
    }
}
