package com.rently.app.core.network

import kotlinx.serialization.SerializationException
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

/** A non-2xx API response with the server's safe, user-facing message. Extends IOException so OkHttp can surface it. */
class ApiException(
    val status: Int,
    val code: String?,
    override val message: String,
    val fields: Map<String, String> = emptyMap(),
) : IOException(message) {
    val isUnauthorized get() = status == 401
    val isForbidden get() = status == 403
    val isNotFound get() = status == 404
    val isConflict get() = status == 409
}

object ErrorMessages {
    const val OFFLINE = "Can't reach Rently. Check your internet connection or the server address in Settings."
    const val TIMEOUT = "The server took too long to respond. Please try again."
    const val UNEXPECTED = "Something went wrong. Please try again."

    fun defaultFor(status: Int): String = when (status) {
        400, 422 -> "Please check the details and try again."
        401 -> "Please sign in to continue."
        403 -> "You are not allowed to do that."
        404 -> "Not found. It may have been removed."
        409 -> "That action is no longer possible. Refresh and try again."
        429 -> "Too many attempts. Please wait a moment."
        in 500..599 -> "Rently is having trouble right now. Please try again shortly."
        else -> UNEXPECTED
    }

    /** One user-friendly sentence for any failure. Never exposes stack traces or internals. */
    fun from(t: Throwable): String = when (t) {
        is ApiException -> if (t.code == "validation" && t.fields.isNotEmpty()) t.fields.values.first() else t.message
        is SocketTimeoutException -> TIMEOUT
        is UnknownHostException, is ConnectException -> OFFLINE
        is IOException -> if (t.message?.contains("canceled", ignoreCase = true) == true) UNEXPECTED else OFFLINE
        is SerializationException -> "Unexpected response from the server. Please update the app."
        else -> UNEXPECTED
    }

    fun isOffline(t: Throwable): Boolean = t !is ApiException && t is IOException
}
