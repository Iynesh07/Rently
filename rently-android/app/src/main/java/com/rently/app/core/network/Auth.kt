package com.rently.app.core.network

import com.rently.app.core.datastore.SessionStore
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import java.io.IOException

/** Adds the bearer token to every API call except the unauthenticated auth endpoints. */
class AuthInterceptor(private val sessions: SessionStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val path = request.url.encodedPath
        val isPublicAuth = path.contains("/auth/") && !path.endsWith("/auth/logout")
        val token = sessions.current()?.accessToken
        if (isPublicAuth || token == null || request.header("Authorization") != null) return chain.proceed(request)
        return chain.proceed(request.newBuilder().header("Authorization", "Bearer $token").build())
    }
}

/** Exchanges a refresh token for a new session using a bare client (no auth interceptor, no authenticator). */
class TokenRefresher(private val client: OkHttpClient, private val server: ServerConfig, private val json: Json) {
    /** Returns the new session, or null when the refresh token was rejected. Throws IOException when offline. */
    fun refresh(refreshToken: String): SessionDto? {
        val body = json.encodeToString(RefreshRequest.serializer(), RefreshRequest(refreshToken))
            .toRequestBody("application/json".toMediaType())
        val request = Request.Builder().url(server.apiUrl("auth/refresh")).post(body).build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return null
            return json.decodeFromString(SessionDto.serializer(), response.body.string())
        }
    }
}

/**
 * On 401, refreshes the session once and retries. Concurrent 401s share one refresh. If the refresh token is rejected
 * the session is cleared and [SessionStore.expired] fires so the UI can ask the user to sign in again.
 */
class TokenAuthenticator(private val sessions: SessionStore, private val refresher: TokenRefresher) : Authenticator {
    private val lock = Any()

    override fun authenticate(route: Route?, response: Response): Request? {
        val sent = response.request.header("Authorization")?.removePrefix("Bearer ") ?: return null
        if (priorResponses(response) >= 2) return null
        synchronized(lock) {
            val current = sessions.current() ?: return null
            if (current.accessToken != sent) {
                // Another call already refreshed the token.
                return response.request.newBuilder().header("Authorization", "Bearer ${current.accessToken}").build()
            }
            val refreshed = try {
                refresher.refresh(current.refreshToken)
            } catch (_: IOException) {
                return null
            }
            if (refreshed == null) {
                sessions.expireBlocking()
                return null
            }
            sessions.saveBlocking(refreshed)
            return response.request.newBuilder().header("Authorization", "Bearer ${refreshed.accessToken}").build()
        }
    }

    private fun priorResponses(response: Response): Int {
        var count = 1
        var prior = response.priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        return count
    }
}

/** Turns error responses into [ApiException] carrying the server's safe message. */
class ErrorInterceptor(private val json: Json) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val response = chain.proceed(chain.request())
        if (response.isSuccessful) return response
        val raw = runCatching { response.peekBody(64 * 1024).string() }.getOrDefault("")
        val detail = runCatching { json.decodeFromString(ApiErrorBody.serializer(), raw).error }.getOrNull()
        val status = response.code
        response.close()
        throw ApiException(
            status = status,
            code = detail?.code,
            message = detail?.message?.takeIf { it.isNotBlank() } ?: ErrorMessages.defaultFor(status),
            fields = detail?.fields.orEmpty(),
        )
    }
}
