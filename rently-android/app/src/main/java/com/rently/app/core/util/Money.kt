package com.rently.app.core.util

import kotlin.math.abs

/** Money is integer paise end to end. These helpers only format and parse for display and input. */
object Money {

    /** 12000050 -> "₹1,20,000.50", 25000 -> "₹250". Indian digit grouping (lakh, crore). */
    fun format(paise: Long?): String {
        if (paise == null) return "—"
        val value = abs(paise)
        val rupees = value / 100
        val fraction = value % 100
        val body = groupIndian(rupees) + if (fraction != 0L) "." + fraction.toString().padStart(2, '0') else ""
        return (if (paise < 0) "-₹" else "₹") + body
    }

    fun format(paise: Int?): String = format(paise?.toLong())

    fun groupIndian(n: Long): String {
        val s = n.toString()
        if (s.length <= 3) return s
        val last3 = s.takeLast(3)
        var rest = s.dropLast(3)
        val parts = ArrayDeque<String>()
        while (rest.length > 2) {
            parts.addFirst(rest.takeLast(2))
            rest = rest.dropLast(2)
        }
        if (rest.isNotEmpty()) parts.addFirst(rest)
        return parts.joinToString(",") + "," + last3
    }

    /** "1,250.5" -> 125050. Returns null for empty, malformed, negative or more than 2 decimals. */
    fun parseRupees(input: String): Long? {
        val clean = input.trim().replace(",", "").removePrefix("₹").trim()
        if (clean.isEmpty()) return null
        if (!Regex("""^\d{1,9}(\.\d{1,2})?$""").matches(clean)) return null
        val parts = clean.split(".")
        val whole = parts[0].toLong()
        val frac = parts.getOrNull(1)?.padEnd(2, '0')?.toLong() ?: 0L
        return whole * 100 + frac
    }

    /** For pre-filling inputs: 125050 -> "1250.50", 25000 -> "250". */
    fun toInput(paise: Long?): String {
        if (paise == null) return ""
        val r = paise / 100
        val f = paise % 100
        return if (f == 0L) r.toString() else "$r." + f.toString().padStart(2, '0')
    }

    fun unitLabel(unit: String?): String = when (unit) {
        "hour" -> "hour"
        "day" -> "day"
        "week" -> "week"
        "month" -> "month"
        else -> unit ?: "day"
    }

    /** "₹250 / day" */
    fun perUnit(paise: Long?, unit: String?): String = "${format(paise)} / ${unitLabel(unit)}"
}
