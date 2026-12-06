package com.rently.app.core.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZonedDateTime

class DatesTest {
    @Test fun `parses backend timestamps into IST`() {
        val z = Dates.parse("2026-12-04T10:30:00+00:00")
        assertNotNull(z)
        assertEquals(16, z!!.hour)
        assertEquals(0, z.minute)
        assertNotNull(Dates.parse("2026-12-04T07:17:49.603601+00:00"))
        assertNull(Dates.parse("not a date"))
        assertNull(Dates.parse(null))
    }

    @Test fun `formats rental durations`() {
        val s = ZonedDateTime.of(2027, 1, 10, 10, 0, 0, 0, Dates.IST)
        assertEquals("1 day", Dates.duration(s, s.plusDays(1)))
        assertEquals("2 days 4 hours", Dates.duration(s, s.plusDays(2).plusHours(4)))
        assertEquals("3 hours", Dates.duration(s, s.plusHours(3)))
        assertEquals("Less than an hour", Dates.duration(s, s.plusMinutes(20)))
    }

    @Test fun `sends ISO instants with offset to the API`() {
        val s = ZonedDateTime.of(2027, 1, 10, 10, 0, 0, 0, Dates.IST)
        assertEquals("2027-01-10T10:00:00+05:30", Dates.toApi(s))
    }

    @Test fun `relative times`() {
        val now = Instant.parse("2026-12-04T12:00:00Z")
        assertEquals("just now", Dates.relative("2026-12-04T11:59:30+00:00", now))
        assertEquals("5 min ago", Dates.relative("2026-12-04T11:55:00+00:00", now))
        assertEquals("3 h ago", Dates.relative("2026-12-04T09:00:00+00:00", now))
        assertEquals("2 d ago", Dates.relative("2026-12-02T12:00:00+00:00", now))
        assertTrue(Dates.relative("2026-10-01T12:00:00+00:00", now).contains("2026"))
    }

    @Test fun `range keeps both ends`() {
        val r = Dates.range("2027-07-16T04:30:00+00:00", "2027-07-18T04:30:00+00:00")
        assertTrue(r, r.contains("16 Jul") && r.contains("18 Jul") && r.contains("→"))
    }
}
