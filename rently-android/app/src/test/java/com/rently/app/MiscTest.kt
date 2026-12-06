package com.rently.app

import android.net.Uri
import com.rently.app.core.network.MediaDto
import com.rently.app.core.network.UploadDto
import com.rently.app.core.notifications.NotificationChannels
import com.rently.app.core.util.displayText
import com.rently.app.feature.auth.AuthMode
import com.rently.app.feature.auth.AuthState
import com.rently.app.feature.auth.AuthViewModel
import com.rently.app.feature.common.UploadQueue
import com.rently.app.feature.product.GalleryPage
import com.rently.app.feature.product.durationRange
import com.rently.app.feature.product.galleryPages
import io.mockk.mockk
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class MiscTest {
    @Test fun `auth form validation per mode`() {
        assertEquals(setOf("email", "password"), AuthViewModel.validate(AuthState(mode = AuthMode.Login)).keys)
        assertEquals(setOf("name", "password"), AuthViewModel.validate(AuthState(mode = AuthMode.SignUp, email = "a@b.co", password = "short")).keys)
        assertTrue(AuthViewModel.validate(AuthState(mode = AuthMode.CodeVerify, email = "a@b.co", code = "123456")).isEmpty())
        assertEquals(setOf("code"), AuthViewModel.validate(AuthState(mode = AuthMode.ResetVerify, email = "a@b.co", code = "12", password = "long-enough-pass")).keys)
        assertTrue(AuthViewModel.validate(AuthState(mode = AuthMode.Forgot, email = "a@b.co")).isEmpty())
    }

    @Test fun `notification types map to channels`() {
        assertEquals(NotificationChannels.MESSAGES, NotificationChannels.channelFor("message"))
        assertEquals(NotificationChannels.BOOKINGS, NotificationChannels.channelFor("booking_accepted"))
        assertEquals(NotificationChannels.BOOKINGS, NotificationChannels.channelFor("claim_raised"))
        assertEquals(NotificationChannels.GENERAL, NotificationChannels.channelFor("listing_approved"))
    }

    @Test fun `attribute values render as text`() {
        assertEquals("Yes", JsonPrimitive(true).displayText())
        assertEquals("true", JsonPrimitive("true").displayText())
        assertEquals("20.1", JsonPrimitive(20.1).displayText())
        assertEquals("EF, RF", JsonArray(listOf(JsonPrimitive("EF"), JsonPrimitive("RF"))).displayText())
        assertEquals("", null.displayText())
    }

    @Test fun `gallery orders photos then spin then videos`() {
        fun m(id: String, type: String, order: Int) = MediaDto(id, mediaType = type, mediaUrl = "u$id", displayOrder = order)
        val pages = galleryPages(
            listOf(m("v", "video", 0), m("i2", "image", 2), m("i1", "image", 1)) + (1..4).map { m("s$it", "spin360_frame", 10 + it) },
        )
        assertEquals(4, pages.size)
        assertEquals("i1", (pages[0] as GalleryPage.Image).media.id)
        assertTrue(pages[2] is GalleryPage.Spin)
        assertTrue(pages[3] is GalleryPage.Video)
        assertTrue("fewer than 3 frames is not a spin", galleryPages(listOf(m("s", "spin360_frame", 0))).isEmpty())
    }

    @Test fun `duration range copy`() {
        assertEquals("2 hours to 60 days", durationRange(2, 1440))
        assertEquals("1 day to 7 days", durationRange(24, 168))
        assertEquals("Flexible", durationRange(null, null))
    }

    @Test fun `upload queue tracks progress, errors and retries`() = runTest {
        var attempts = 0
        val uploaded = mutableListOf<UploadDto>()
        val queue = UploadQueue(this, max = 2, onUploaded = { uploaded += it }) {
            attempts++
            if (attempts == 1) throw IOException("offline")
            UploadDto(path = "booking/$attempts.jpg", previewUrl = "https://x/$attempts.jpg")
        }
        val uri = mockk<Uri>(relaxed = true)
        queue.add(listOf(uri, uri, uri))
        assertEquals("max is enforced", 2, queue.items.value.size)
        assertTrue(queue.busy)
        advanceUntilIdle()
        assertFalse(queue.busy)
        assertTrue(queue.hasErrors)
        assertEquals(1, queue.paths.size)
        queue.retry(queue.items.value.first { it.error != null }.key)
        advanceUntilIdle()
        assertEquals(2, queue.paths.size)
        assertEquals(2, uploaded.size)
        queue.remove(queue.items.value.first().key)
        assertEquals(1, queue.items.value.size)
    }
}
