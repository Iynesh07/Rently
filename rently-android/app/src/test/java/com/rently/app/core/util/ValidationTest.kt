package com.rently.app.core.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class ValidationTest {
    @Test fun email() {
        assertNull(Validation.email("divya@rently.local"))
        assertNotNull(Validation.email(""))
        assertNotNull(Validation.email("divya@"))
        assertNotNull(Validation.email("no spaces@x.com"))
    }

    @Test fun `password needs 10 to 72 characters`() {
        assertNotNull(Validation.password("short"))
        assertNull(Validation.password("Rently-dev-2026!"))
        assertNotNull(Validation.password("x".repeat(73)))
    }

    @Test fun `normalises Indian mobile numbers`() {
        assertEquals("+919840000105", Validation.normalizeIndianMobile("98400 00105"))
        assertEquals("+919840000105", Validation.normalizeIndianMobile("+91 98400-00105"))
        assertEquals("+919840000105", Validation.normalizeIndianMobile("09840000105"))
        assertNull(Validation.normalizeIndianMobile("12345"))
        assertNull(Validation.normalizeIndianMobile("5840000105"))
    }

    @Test fun `pin codes and otp`() {
        assertNull(Validation.pincode("600059"))
        assertNotNull(Validation.pincode("060059"))
        assertNull(Validation.otp("123456"))
        assertNotNull(Validation.otp("12a456"))
    }
}
