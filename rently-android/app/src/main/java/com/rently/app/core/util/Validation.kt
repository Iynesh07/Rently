package com.rently.app.core.util

/** Client-side checks mirror the server's Zod rules so users get instant feedback. The server stays authoritative. */
object Validation {
    private val emailRegex = Regex("""^[^\s@]+@[^\s@]+\.[^\s@]{2,}$""")

    fun email(value: String): String? = when {
        value.isBlank() -> "Enter your email"
        !emailRegex.matches(value.trim()) -> "Enter a valid email"
        else -> null
    }

    fun password(value: String): String? = when {
        value.length < 10 -> "Use at least 10 characters"
        value.length > 72 -> "Use at most 72 characters"
        else -> null
    }

    fun fullName(value: String): String? = when {
        value.trim().length < 2 -> "Enter your name"
        value.trim().length > 120 -> "Name is too long"
        else -> null
    }

    fun otp(value: String): String? = if (Regex("""^\d{6,10}$""").matches(value.trim())) null else "Enter the code from the email"

    /** Returns +91XXXXXXXXXX for valid Indian mobile numbers, null otherwise. */
    fun normalizeIndianMobile(value: String): String? {
        val compact = value.trim().replace(" ", "").replace("-", "")
        val withCode = if (compact.startsWith("+91")) compact else "+91" + compact.removePrefix("0")
        return if (Regex("""^\+91[6-9]\d{9}$""").matches(withCode)) withCode else null
    }

    fun pincode(value: String): String? = if (Regex("""^[1-9]\d{5}$""").matches(value.trim())) null else "Enter a 6-digit PIN code"

    fun required(value: String, label: String, min: Int = 1): String? =
        if (value.trim().length < min) (if (min <= 1) "$label is required" else "$label is too short") else null
}
