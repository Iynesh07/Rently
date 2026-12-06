package com.rently.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import com.rently.app.core.network.AddressDto
import com.rently.app.core.network.AppealRequest
import com.rently.app.core.network.BlockRequest
import com.rently.app.core.network.BookingDetailDto
import com.rently.app.core.network.BookingSummaryDto
import com.rently.app.core.network.BusinessRequest
import com.rently.app.core.network.ChecklistDto
import com.rently.app.core.network.ClaimRequest
import com.rently.app.core.network.ClaimResponseRequest
import com.rently.app.core.network.ConditionRequest
import com.rently.app.core.network.CreateBookingDto
import com.rently.app.core.network.CreateBookingRequest
import com.rently.app.core.network.DashboardDto
import com.rently.app.core.network.ListingDetailDto
import com.rently.app.core.network.ListingDraftDto
import com.rently.app.core.network.MeDto
import com.rently.app.core.network.MessagesDto
import com.rently.app.core.network.MyListingDto
import com.rently.app.core.network.NotificationDto
import com.rently.app.core.network.PageDto
import com.rently.app.core.network.PauseRequest
import com.rently.app.core.network.PaymentStartDto
import com.rently.app.core.network.PhoneRequest
import com.rently.app.core.network.PhoneVerifyRequest
import com.rently.app.core.network.ReasonRequest
import com.rently.app.core.network.RenderRequest
import com.rently.app.core.network.RentlyApi
import com.rently.app.core.network.ReportRequest
import com.rently.app.core.network.ReviewRequest
import com.rently.app.core.network.SandboxPayRequest
import com.rently.app.core.network.SendMessageRequest
import com.rently.app.core.network.UpdateListingRequest
import com.rently.app.core.network.UpdateProfileRequest
import com.rently.app.core.network.UploadDto
import com.rently.app.core.datastore.SessionStore
import com.rently.app.core.util.Dates
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import okhttp3.MediaType
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okio.BufferedSink
import okio.source
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.time.ZonedDateTime
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.max

@Singleton
class BookingRepository @Inject constructor(private val api: RentlyApi) {
    suspend fun list(role: String, page: Int): PageDto<BookingSummaryDto> = api.bookings(role, page)

    suspend fun request(productId: String, start: ZonedDateTime, end: ZonedDateTime, fulfilment: String, note: String?): CreateBookingDto =
        api.createBooking(CreateBookingRequest(productId, Dates.toApi(start), Dates.toApi(end), fulfilment, note?.trim()?.takeIf { it.isNotEmpty() }))

    suspend fun detail(id: String): BookingDetailDto = api.booking(id)
    suspend fun accept(id: String) = api.accept(id)
    suspend fun decline(id: String, reason: String) = api.decline(id, ReasonRequest(reason.trim()))
    suspend fun cancel(id: String, reason: String) = api.cancel(id, ReasonRequest(reason.trim()))
    suspend fun startPayment(id: String): PaymentStartDto = api.startPayment(id)
    suspend fun sandboxPay(id: String, orderId: String, success: Boolean) =
        api.sandboxPay(id, SandboxPayRequest(orderId, if (success) "success" else "failure"))

    suspend fun recordCondition(id: String, stage: String, evidence: List<String>, checklist: ChecklistDto) {
        val body = ConditionRequest(evidence, checklist)
        if (stage == "handover") api.handover(id, body) else api.returnItem(id, body)
    }

    suspend fun complete(id: String) = api.complete(id)
    suspend fun raiseClaim(id: String, type: String, description: String, amountRupees: String, evidence: List<String>) =
        api.raiseClaim(id, ClaimRequest(type, description.trim(), amountRupees.trim(), evidence))
    suspend fun respondClaim(claimId: String, accept: Boolean, text: String, evidence: List<String>) =
        api.respondClaim(claimId, ClaimResponseRequest(if (accept) "accept" else "contest", text.trim(), evidence))
    suspend fun withdrawClaim(claimId: String) = api.withdrawClaim(claimId)
    suspend fun review(id: String, type: String, criteria: Map<String, Int>, text: String) = api.review(id, ReviewRequest(type, criteria, text.trim()))
    suspend fun appeal(id: String, message: String) = api.appeal(id, AppealRequest(message.trim()))
    suspend fun messages(id: String): MessagesDto = api.messages(id)
    suspend fun sendMessage(id: String, content: String, attachments: List<String>) = api.sendMessage(id, SendMessageRequest(content.trim(), attachments))
}

@Singleton
class ListingRepository @Inject constructor(private val api: RentlyApi) {
    suspend fun mine(): List<MyListingDto> = api.myListings().items
    suspend fun create(): String = api.createListing().id
    suspend fun get(id: String): ListingDetailDto = api.listing(id)
    suspend fun update(id: String, section: String, data: JsonObject) = api.updateListing(id, UpdateListingRequest(section, data))
    suspend fun analyze(id: String): ListingDraftDto = api.analyze(id)
    suspend fun describe(id: String): String = api.describe(id).description
    suspend fun submit(id: String): String = api.submit(id).status
    suspend fun pause(id: String, paused: Boolean) = api.pause(id, PauseRequest(paused))
    suspend fun delete(id: String) = api.deleteListing(id)
    suspend fun addBlock(id: String, start: String, end: String, status: String, note: String?) =
        api.addBlock(id, BlockRequest(start, end, status, note?.trim()?.takeIf { it.isNotEmpty() }))
    suspend fun removeBlock(id: String, blockId: String) = api.removeBlock(id, blockId)
    suspend fun removeMedia(id: String, mediaId: String) = api.removeMedia(id, mediaId)
    suspend fun render(id: String, templateId: String): String = api.render(id, RenderRequest(templateId)).jobId
    suspend fun retryRender(jobId: String) = api.retryRender(jobId)
}

@Singleton
class ProfileRepository @Inject constructor(private val api: RentlyApi, sessions: SessionStore) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val _me = MutableStateFlow<MeDto?>(null)
    val me: StateFlow<MeDto?> = _me.asStateFlow()

    init {
        scope.launch { sessions.session.collect { if (it == null) _me.value = null } }
    }

    suspend fun refresh(): MeDto = api.me().also { _me.value = it }
    suspend fun update(fullName: String, bio: String?, homeLocalityId: String?) {
        api.updateMe(UpdateProfileRequest(fullName.trim(), bio?.trim()?.takeIf { it.isNotEmpty() }, homeLocalityId))
        refresh()
    }
    suspend fun sendPhoneCode(phone: String): String? = api.sendPhoneOtp(PhoneRequest(phone)).sandboxCode
    suspend fun verifyPhone(phone: String, code: String) {
        api.verifyPhoneOtp(PhoneVerifyRequest(phone, code.trim()))
        refresh()
    }
    suspend fun requestIdentity() { api.requestIdentity(); refresh() }
    suspend fun saveBusiness(name: String, description: String?) {
        api.saveBusiness(BusinessRequest(name.trim(), description?.trim()?.takeIf { it.isNotEmpty() }))
        refresh()
    }
    suspend fun requestDeletion() { api.requestDeletion(); refresh() }
    suspend fun addresses(): List<AddressDto> = api.addresses().items
    suspend fun dashboard(): DashboardDto = api.dashboard()
    suspend fun notifications(page: Int): PageDto<NotificationDto> = api.notifications(page)
    suspend fun markAllRead() { api.readAllNotifications(); _me.value = _me.value?.copy(unreadNotifications = 0) }
    suspend fun markRead(id: String) { api.readNotification(id) }
    suspend fun report(targetType: String, targetId: String, reason: String, details: String?) =
        api.report(ReportRequest(targetType, targetId, reason, details?.trim()?.takeIf { it.isNotEmpty() }))
}

enum class UploadKind(val api: String) { ProductImage("product_image"), ProductVideo("product_video"), Evidence("evidence"), Chat("chat"), Avatar("avatar") }

/** Uploads photos and videos to POST /uploads. Images are re-encoded as JPEG (max 2048 px) to save mobile data. */
@Singleton
class UploadRepository @Inject constructor(@ApplicationContext private val context: Context, private val api: RentlyApi) {

    suspend fun upload(uri: Uri, kind: UploadKind, productId: String? = null, bookingId: String? = null, spin: Boolean = false): UploadDto =
        withContext(Dispatchers.IO) {
            val text = "text/plain".toMediaType()
            val part = if (kind == UploadKind.ProductVideo) videoPart(uri) else imagePart(uri)
            api.upload(
                kind = kind.api.toRequestBody(text),
                productId = productId?.toRequestBody(text),
                bookingId = bookingId?.toRequestBody(text),
                spin = if (spin) "1".toRequestBody(text) else null,
                file = part,
            )
        }

    private fun imagePart(uri: Uri): MultipartBody.Part {
        val bitmap = decodeScaled(uri, MAX_EDGE) ?: throw IOException("Could not read that image.")
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 85, out)
        bitmap.recycle()
        return MultipartBody.Part.createFormData("file", "photo.jpg", out.toByteArray().toRequestBody("image/jpeg".toMediaType()))
    }

    private fun videoPart(uri: Uri): MultipartBody.Part {
        val resolver = context.contentResolver
        val type = (resolver.getType(uri) ?: "video/mp4").toMediaType()
        val length = resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
        if (length > 50L * 1024 * 1024) throw IOException("Videos must be 50 MB or smaller.")
        val body = object : RequestBody() {
            override fun contentType(): MediaType = type
            override fun contentLength(): Long = length
            override fun writeTo(sink: BufferedSink) {
                resolver.openInputStream(uri)?.source()?.use { sink.writeAll(it) } ?: throw IOException("Could not read that video.")
            }
        }
        return MultipartBody.Part.createFormData("file", "video.mp4", body)
    }

    private fun decodeScaled(uri: Uri, maxEdge: Int): Bitmap? {
        val resolver = context.contentResolver
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            // ImageDecoder applies EXIF rotation.
            return runCatching {
                ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
                    val size = info.size
                    val scale = maxEdge.toFloat() / max(size.width, size.height)
                    if (scale < 1f) decoder.setTargetSize((size.width * scale).toInt(), (size.height * scale).toInt())
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                }
            }.getOrNull()
        }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxEdge) sample *= 2
        return resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
    }

    private companion object {
        const val MAX_EDGE = 2048
    }
}
