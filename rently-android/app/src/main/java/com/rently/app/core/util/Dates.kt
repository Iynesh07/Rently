package com.rently.app.core.util

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** All rental times are shown in India Standard Time, matching the backend's business rules. */
object Dates {
    val IST: ZoneId = ZoneId.of("Asia/Kolkata")
    private val locale: Locale = Locale.forLanguageTag("en-IN")

    private val dayTime = DateTimeFormatter.ofPattern("EEE, d MMM, h:mm a", locale)
    private val shortDayTime = DateTimeFormatter.ofPattern("d MMM, h:mm a", locale)
    private val date = DateTimeFormatter.ofPattern("d MMM yyyy", locale)
    private val shortDate = DateTimeFormatter.ofPattern("EEE, d MMM", locale)
    private val monthYear = DateTimeFormatter.ofPattern("MMM yyyy", locale)
    private val time = DateTimeFormatter.ofPattern("h:mm a", locale)

    fun parse(iso: String?): ZonedDateTime? =
        iso?.let { runCatching { OffsetDateTime.parse(it).atZoneSameInstant(IST) }.getOrNull() }

    fun dateTime(iso: String?): String = parse(iso)?.format(dayTime) ?: "—"
    fun shortDateTime(iso: String?): String = parse(iso)?.format(shortDayTime) ?: "—"
    fun date(iso: String?): String = parse(iso)?.format(date) ?: "—"
    fun shortDate(z: ZonedDateTime): String = z.format(shortDate)
    fun time(z: ZonedDateTime): String = z.format(time)
    fun monthYear(iso: String?): String = parse(iso)?.format(monthYear) ?: "—"

    fun range(startIso: String?, endIso: String?): String {
        val s = parse(startIso) ?: return "—"
        val e = parse(endIso) ?: return s.format(shortDayTime)
        return "${s.format(shortDayTime)} → ${e.format(shortDayTime)}"
    }

    /** "just now", "5 min ago", "3 h ago", "2 d ago", otherwise the date. */
    fun relative(iso: String?, now: Instant = Instant.now()): String {
        val t = parse(iso)?.toInstant() ?: return ""
        val d = Duration.between(t, now)
        return when {
            d.isNegative || d.toMinutes() < 1 -> "just now"
            d.toMinutes() < 60 -> "${d.toMinutes()} min ago"
            d.toHours() < 24 -> "${d.toHours()} h ago"
            d.toDays() < 7 -> "${d.toDays()} d ago"
            else -> date(iso)
        }
    }

    /** "2 days 4 hours", "3 hours", "1 day". */
    fun duration(start: ZonedDateTime, end: ZonedDateTime): String {
        val totalHours = Duration.between(start, end).toHours().coerceAtLeast(0)
        val days = totalHours / 24
        val hours = totalHours % 24
        val parts = buildList {
            if (days > 0) add("$days day${if (days == 1L) "" else "s"}")
            if (hours > 0) add("$hours hour${if (hours == 1L) "" else "s"}")
        }
        return parts.joinToString(" ").ifEmpty { "Less than an hour" }
    }

    /** ISO-8601 instant with offset, the format the API expects for booking times. */
    fun toApi(z: ZonedDateTime): String = z.toOffsetDateTime().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

    /** "YYYY-MM-DD" used by search filters and availability blocks. */
    fun toApiDate(d: LocalDate): String = d.toString()

    fun istDateFromUtcMillis(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(ZoneId.of("UTC")).toLocalDate()

    fun now(): ZonedDateTime = ZonedDateTime.now(IST)
}
