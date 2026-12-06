package com.rently.app.domain

import java.time.Duration
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import com.rently.app.core.util.Dates

/** Client-side checks for a requested rental window. The server re-checks availability, duration and pricing. */
object RentalWindow {
    fun at(date: LocalDate, time: LocalTime): ZonedDateTime = ZonedDateTime.of(date, time, Dates.IST)

    fun validate(start: ZonedDateTime, end: ZonedDateTime, minHours: Int?, maxHours: Int?, now: ZonedDateTime = Dates.now()): String? {
        if (!start.isAfter(now.plusMinutes(30))) return "Start at least 30 minutes from now."
        if (!end.isAfter(start)) return "The return time must be after the start time."
        val hours = Duration.between(start, end).toMinutes() / 60.0
        if (minHours != null && hours < minHours) return "The minimum rental is ${formatHours(minHours)}."
        if (maxHours != null && hours > maxHours) return "The maximum rental is ${formatHours(maxHours)}."
        return null
    }

    fun formatHours(h: Int): String = if (h >= 24 && h % 24 == 0) "${h / 24} day${if (h == 24) "" else "s"}" else "$h hour${if (h == 1) "" else "s"}"

    /** Sensible default: tomorrow 10:00 to the day after, IST. */
    fun defaultWindow(now: ZonedDateTime = Dates.now()): Pair<ZonedDateTime, ZonedDateTime> {
        val start = at(now.toLocalDate().plusDays(1), LocalTime.of(10, 0))
        return start to start.plusDays(1)
    }
}
