package com.rently.app.core.util

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull

/** Human-readable text for dynamic category attribute values (string, number, boolean or list). */
fun JsonElement?.displayText(): String = when (this) {
    null, JsonNull -> ""
    is JsonPrimitive -> booleanOrNull?.let { if (it) "Yes" else "No" }.takeIf { !isString } ?: contentOrNull.orEmpty()
    is JsonArray -> joinToString(", ") { it.displayText() }
    is JsonObject -> entries.joinToString(", ") { "${it.key}: ${it.value.displayText()}" }
}

/** Raw editable text for an attribute value (lists become comma-separated). */
fun JsonElement?.editText(): String = when (this) {
    null, JsonNull -> ""
    is JsonPrimitive -> contentOrNull.orEmpty()
    is JsonArray -> joinToString(", ") { (it as? JsonPrimitive)?.contentOrNull.orEmpty() }
    is JsonObject -> toString()
}

fun JsonObject?.string(vararg keys: String): String? =
    keys.firstNotNullOfOrNull { k -> (this?.get(k) as? JsonPrimitive)?.contentOrNull }

fun JsonObject?.boolean(vararg keys: String): Boolean? =
    keys.firstNotNullOfOrNull { k -> (this?.get(k) as? JsonPrimitive)?.booleanOrNull }

fun JsonObject?.stringList(vararg keys: String): List<String> =
    keys.firstNotNullOfOrNull { k -> (this?.get(k) as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull } }.orEmpty()
