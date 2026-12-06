package com.rently.app.data

import com.rently.app.core.database.CacheDao
import com.rently.app.core.database.CacheEntity
import com.rently.app.core.database.LibraryDao
import com.rently.app.core.database.RecentProductEntity
import com.rently.app.core.database.SavedProductEntity
import com.rently.app.core.datastore.SessionStore
import com.rently.app.core.network.ApiException
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.network.CreateBookingDto
import com.rently.app.core.network.CreateBookingRequest
import com.rently.app.core.network.EmailRequest
import com.rently.app.core.network.ItemsDto
import com.rently.app.core.network.LatLngRequest
import com.rently.app.core.network.LocationResolveDto
import com.rently.app.core.network.LoginRequest
import com.rently.app.core.network.OtpVerifyRequest
import com.rently.app.core.network.PageDto
import com.rently.app.core.network.ProductDetailDto
import com.rently.app.core.network.ProductSummaryDto
import com.rently.app.core.network.PublicUserDto
import com.rently.app.core.network.QuoteDto
import com.rently.app.core.network.QuoteRequest
import com.rently.app.core.network.RentlyApi
import com.rently.app.core.network.ResetPasswordRequest
import com.rently.app.core.network.SessionDto
import com.rently.app.core.network.SignUpRequest
import com.rently.app.domain.SearchFilters
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import java.io.IOException
import java.time.ZonedDateTime
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepository @Inject constructor(
    private val api: RentlyApi,
    private val sessions: SessionStore,
    private val cache: CacheDao,
) {
    val session: StateFlow<SessionDto?> = sessions.session
    val expired = sessions.expired

    suspend fun login(email: String, password: String) = sessions.save(api.login(LoginRequest(email.trim(), password)))

    suspend fun signUp(fullName: String, email: String, password: String): String =
        api.signUp(SignUpRequest(email.trim(), password, fullName.trim())).message ?: "Check your email for a 6-digit code."

    suspend fun sendEmailCode(email: String): String = api.sendEmailOtp(EmailRequest(email.trim())).message ?: "Code sent."

    /** type = "email" for passwordless sign-in, "signup" to confirm a new account. */
    suspend fun verifyEmailCode(email: String, code: String, type: String) =
        sessions.save(api.verifyEmailOtp(OtpVerifyRequest(email.trim(), code.trim(), type)))

    suspend fun requestPasswordReset(email: String): String = api.recover(EmailRequest(email.trim())).message ?: "Check your email."

    suspend fun resetPassword(email: String, code: String, password: String) =
        sessions.save(api.resetPassword(ResetPasswordRequest(email.trim(), code.trim(), password)))

    suspend fun logout() {
        runCatching { api.logout() }
        sessions.save(null)
        cache.clear()
    }
}

/** Result of a feed load that may have come from the offline cache. */
data class FeedResult(val page: PageDto<ProductSummaryDto>, val fromCache: Boolean)

@Singleton
class CatalogRepository @Inject constructor(
    private val api: RentlyApi,
    private val cache: CacheDao,
    private val library: LibraryDao,
    private val json: Json,
) {
    private val _config = MutableStateFlow<ConfigDto?>(null)
    val config: StateFlow<ConfigDto?> = _config.asStateFlow()

    suspend fun loadConfig(force: Boolean = false): ConfigDto {
        _config.value?.takeIf { !force }?.let { return it }
        val result = cached("config", ConfigDto.serializer()) { api.config() }
        _config.value = result.first
        return result.first
    }

    suspend fun products(filters: SearchFilters, lat: Double?, lng: Double?, page: Int): FeedResult {
        val query = filters.toQuery(lat, lng, page)
        val cacheable = page == 1 && filters == SearchFilters(sort = filters.sort) && filters.category == null
        if (!cacheable) return FeedResult(api.products(query), fromCache = false)
        val key = "feed:${lat?.let { "%.3f".format(java.util.Locale.ROOT, it) }}:${lng?.let { "%.3f".format(java.util.Locale.ROOT, it) }}:${filters.sort}"
        val (data, fromCache) = cached(key, PageDto.serializer(ProductSummaryDto.serializer())) { api.products(query) }
        return FeedResult(data, fromCache)
    }

    suspend fun product(id: String, lat: Double?, lng: Double?): ProductDetailDto {
        val detail = api.product(id, latLng(lat, lng))
        val p = detail.product
        library.addRecent(
            RecentProductEntity(
                id = p.id,
                name = p.name.orEmpty(),
                imageUrl = detail.media.firstOrNull { it.mediaType == "image" }?.mediaUrl,
                pricePaise = p.rentalPricePaise,
                unit = p.rentalUnit,
                viewedAt = System.currentTimeMillis(),
            ),
        )
        library.trimRecent()
        return detail
    }

    suspend fun similar(id: String, lat: Double?, lng: Double?): ItemsDto<ProductSummaryDto> = api.similar(id, latLng(lat, lng))

    suspend fun quote(productId: String, start: ZonedDateTime, end: ZonedDateTime, fulfilment: String): QuoteDto =
        api.quote(productId, QuoteRequest(com.rently.app.core.util.Dates.toApi(start), com.rently.app.core.util.Dates.toApi(end), fulfilment))

    suspend fun user(id: String): PublicUserDto = api.user(id)

    suspend fun resolveLocation(lat: Double, lng: Double): LocationResolveDto = api.resolveLocation(LatLngRequest(lat, lng))

    private fun latLng(lat: Double?, lng: Double?) =
        if (lat != null && lng != null) mapOf("lat" to lat.toString(), "lng" to lng.toString()) else emptyMap()

    /** Network first; on connectivity failure fall back to the last cached copy. */
    private suspend fun <T> cached(key: String, serializer: KSerializer<T>, load: suspend () -> T): Pair<T, Boolean> = try {
        val fresh = load()
        cache.put(CacheEntity(key, json.encodeToString(serializer, fresh), System.currentTimeMillis()))
        fresh to false
    } catch (e: IOException) {
        if (e is ApiException) throw e
        val hit = cache.get(key) ?: throw e
        json.decodeFromString(serializer, hit.json) to true
    }
}

@Singleton
class LibraryRepository @Inject constructor(private val dao: LibraryDao) {
    val saved: Flow<List<SavedProductEntity>> = dao.saved()
    val recent: Flow<List<RecentProductEntity>> = dao.recent()

    fun isSaved(id: String): Flow<Boolean> = dao.isSaved(id)

    suspend fun setSaved(item: SavedProductEntity, saved: Boolean) {
        if (saved) dao.save(item) else dao.unsave(item.id)
    }

    suspend fun clearRecent() = dao.clearRecent()

    companion object {
        fun fromSummary(p: ProductSummaryDto) = SavedProductEntity(
            p.id, p.name, p.primaryImageUrl, p.rentalPricePaise, p.rentalUnit, p.localityName, System.currentTimeMillis(),
        )

        fun fromDetail(d: ProductDetailDto) = SavedProductEntity(
            d.product.id,
            d.product.name.orEmpty(),
            d.media.firstOrNull { it.mediaType == "image" }?.mediaUrl,
            d.product.rentalPricePaise,
            d.product.rentalUnit,
            d.locality,
            System.currentTimeMillis(),
        )
    }
}
