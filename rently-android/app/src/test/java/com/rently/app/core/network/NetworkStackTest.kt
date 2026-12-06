package com.rently.app.core.network

import com.rently.app.core.datastore.SessionPersistence
import com.rently.app.core.datastore.SessionStore
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

private class MemoryPersistence : SessionPersistence {
    var value: String? = null
    override suspend fun read() = value
    override suspend fun write(value: String?) { this.value = value }
}

/** Exercises the real OkHttp/Retrofit stack (interceptors, authenticator, JSON) against a local mock server. */
class NetworkStackTest {
    private lateinit var server: MockWebServer
    private lateinit var sessions: SessionStore
    private lateinit var api: RentlyApi
    private val persistence = MemoryPersistence()

    @Before fun setUp() = runTest {
        server = MockWebServer()
        server.start()
        val config = ServerConfig(server.url("/").toString(), allowCustom = false)
        sessions = SessionStore(persistence, RentlyJson)
        sessions.load()
        val base = OkHttpClient()
        val refresher = TokenRefresher(base.newBuilder().addInterceptor(ServerRewriteInterceptor(config)).build(), config, RentlyJson)
        val client = base.newBuilder()
            .addInterceptor(ServerRewriteInterceptor(config))
            .addInterceptor(ErrorInterceptor(RentlyJson))
            .addInterceptor(AuthInterceptor(sessions))
            .authenticator(TokenAuthenticator(sessions, refresher))
            .build()
        api = Retrofit.Builder()
            .baseUrl(ServerConfig.PLACEHOLDER_BASE)
            .client(client)
            .addConverterFactory(RentlyJson.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(RentlyApi::class.java)
    }

    @After fun tearDown() = server.close()

    private fun json(code: Int, body: String) = MockResponse.Builder().code(code).addHeader("Content-Type", "application/json").body(body).build()

    private fun session(access: String) = SessionDto(access, "refresh-$access", 1_900_000_000, "user-1", "a@b.co")

    @Test fun `rewrites to the configured server and sends snake_case`() = runTest {
        server.enqueue(json(200, """{"access_token":"t1","refresh_token":"r1","expires_at":1900000000,"user_id":"u1","email":"a@b.co"}"""))
        val s = api.login(LoginRequest("a@b.co", "secret-password"))
        assertEquals("t1", s.accessToken)
        val req = server.takeRequest()
        assertEquals("/api/v1/auth/login", req.url.encodedPath)
        assertEquals("""{"email":"a@b.co","password":"secret-password"}""", req.body!!.utf8())
        assertNull("auth endpoints never carry a token", req.headers["Authorization"])
    }

    @Test fun `adds the bearer token to private calls`() = runTest {
        sessions.save(session("abc"))
        server.enqueue(json(200, """{"id":"u1","email":"a@b.co","unread_notifications":3}"""))
        val me = api.me()
        assertEquals(3, me.unreadNotifications)
        assertEquals("Bearer abc", server.takeRequest().headers["Authorization"])
    }

    @Test fun `refreshes an expired token once and retries`() = runTest {
        sessions.save(session("old"))
        server.enqueue(json(401, """{"error":{"code":"session_expired","message":"Your session has expired."}}"""))
        server.enqueue(json(200, """{"access_token":"new","refresh_token":"r2","expires_at":1900000000,"user_id":"user-1"}"""))
        server.enqueue(json(200, """{"id":"user-1"}"""))
        api.me()
        assertEquals("Bearer old", server.takeRequest().headers["Authorization"])
        val refresh = server.takeRequest()
        assertEquals("/api/v1/auth/refresh", refresh.url.encodedPath)
        assertTrue(refresh.body!!.utf8().contains("\"refresh_token\":\"refresh-old\""))
        assertEquals("Bearer new", server.takeRequest().headers["Authorization"])
        assertEquals("new", sessions.current()?.accessToken)
        assertTrue("session persisted", persistence.value!!.contains("\"new\""))
    }

    @Test fun `clears the session when the refresh token is rejected`() = runTest {
        sessions.save(session("old"))
        server.enqueue(json(401, """{"error":{"code":"session_expired","message":"Your session has expired. Please sign in again."}}"""))
        server.enqueue(json(401, """{"error":{"code":"session_expired","message":"expired"}}"""))
        try {
            api.me()
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(401, e.status)
        }
        assertNull(sessions.current())
        assertNull(persistence.value)
    }

    @Test fun `maps error bodies to friendly ApiException messages`() = runTest {
        server.enqueue(json(409, """{"error":{"code":"conflict","message":"Those dates were just booked by someone else. Please choose different dates."}}"""))
        try {
            api.accept("b1")
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(409, e.status)
            assertEquals("conflict", e.code)
            assertEquals("Those dates were just booked by someone else. Please choose different dates.", ErrorMessages.from(e))
        }
    }

    @Test fun `validation errors surface the first field message`() = runTest {
        server.enqueue(json(422, """{"error":{"code":"validation","message":"Please check the highlighted fields.","fields":{"newAddress.pincode":"Enter a 6-digit PIN code"}}}"""))
        try {
            api.health()
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals("Enter a 6-digit PIN code", ErrorMessages.from(e))
        }
    }

    @Test fun `non JSON server errors get a safe default message`() = runTest {
        server.enqueue(MockResponse.Builder().code(502).body("<html>Bad gateway</html>").build())
        try {
            api.config()
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(502, e.status)
            assertTrue(e.message.startsWith("Rently is having trouble"))
        }
    }

    @Test fun `session store survives a reload`() = runTest {
        sessions.save(session("persisted"))
        val reloaded = SessionStore(persistence, RentlyJson)
        reloaded.load()
        assertEquals("persisted", reloaded.session.first()?.accessToken)
    }
}

class ServerConfigTest {
    @Test fun `normalises user entered addresses`() {
        assertEquals("http://192.168.1.20:3000/", ServerConfig.normalize("192.168.1.20:3000").toString())
        assertEquals("https://rently.example.com/app/", ServerConfig.normalize("https://rently.example.com/app").toString())
        assertNull(ServerConfig.normalize(""))
        assertNull(ServerConfig.normalize("ftp://x"))
    }

    @Test fun `rewrites placeholder requests keeping path and query`() {
        val base = "http://10.0.2.2:3000/".toHttpUrl()
        val out = ServerConfig.rewrite("https://rently.invalid/api/v1/products?q=cam&page=2".toHttpUrl(), base)
        assertEquals("http://10.0.2.2:3000/api/v1/products?q=cam&page=2", out.toString())
        val prefixed = ServerConfig.rewrite("https://rently.invalid/api/v1/me".toHttpUrl(), "https://x.com/rently/".toHttpUrl())
        assertEquals("https://x.com/rently/api/v1/me", prefixed.toString())
    }

    @Test fun `maps loopback media hosts to the server host`() {
        val media = "http://127.0.0.1:8000/storage/v1/object/public/a.jpg".toHttpUrl()
        assertEquals("http://192.168.1.20:8000/storage/v1/object/public/a.jpg", ServerConfig.rewriteMedia(media, "http://192.168.1.20:3000/".toHttpUrl()).toString())
        assertEquals(media, ServerConfig.rewriteMedia(media, "http://127.0.0.1:3000/".toHttpUrl()))
        val cdn = "https://cdn.example.com/a.jpg".toHttpUrl()
        assertEquals(cdn, ServerConfig.rewriteMedia(cdn, "http://192.168.1.20:3000/".toHttpUrl()))
    }
}
