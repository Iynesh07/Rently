package com.rently.app.core.network

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.QueryMap

/** Rently REST API v1. Paths are relative to {server}/api/v1/. */
interface RentlyApi {

    // Auth
    @POST("auth/signup") suspend fun signUp(@Body body: SignUpRequest): OkDto
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): SessionDto
    @POST("auth/otp") suspend fun sendEmailOtp(@Body body: EmailRequest): OkDto
    @POST("auth/otp/verify") suspend fun verifyEmailOtp(@Body body: OtpVerifyRequest): SessionDto
    @POST("auth/recover") suspend fun recover(@Body body: EmailRequest): OkDto
    @POST("auth/password/reset") suspend fun resetPassword(@Body body: ResetPasswordRequest): SessionDto
    @POST("auth/logout") suspend fun logout(): OkDto

    // Catalogue
    @GET("health") suspend fun health(): OkDto
    @GET("config") suspend fun config(): ConfigDto
    @POST("location/resolve") suspend fun resolveLocation(@Body body: LatLngRequest): LocationResolveDto
    @GET("products") suspend fun products(@QueryMap query: Map<String, String>): PageDto<ProductSummaryDto>
    @GET("products/{id}") suspend fun product(@Path("id") id: String, @QueryMap query: Map<String, String>): ProductDetailDto
    @GET("products/{id}/similar") suspend fun similar(@Path("id") id: String, @QueryMap query: Map<String, String>): ItemsDto<ProductSummaryDto>
    @POST("products/{id}/quote") suspend fun quote(@Path("id") id: String, @Body body: QuoteRequest): QuoteDto
    @GET("users/{id}") suspend fun user(@Path("id") id: String): PublicUserDto

    // Me
    @GET("me") suspend fun me(): MeDto
    @PATCH("me") suspend fun updateMe(@Body body: UpdateProfileRequest): OkDto
    @POST("me/phone/send") suspend fun sendPhoneOtp(@Body body: PhoneRequest): PhoneSendDto
    @POST("me/phone/verify") suspend fun verifyPhoneOtp(@Body body: PhoneVerifyRequest): OkDto
    @POST("me/identity") suspend fun requestIdentity(): OkDto
    @POST("me/business") suspend fun saveBusiness(@Body body: BusinessRequest): OkDto
    @POST("me/deletion") suspend fun requestDeletion(): OkDto
    @GET("me/addresses") suspend fun addresses(): ItemsDto<AddressDto>
    @GET("dashboard") suspend fun dashboard(): DashboardDto
    @GET("notifications") suspend fun notifications(@Query("page") page: Int = 1): PageDto<NotificationDto>
    @POST("notifications/read-all") suspend fun readAllNotifications(): OkDto
    @POST("notifications/{id}/read") suspend fun readNotification(@Path("id") id: String): OkDto
    @POST("reports") suspend fun report(@Body body: ReportRequest): OkDto

    @Multipart
    @POST("uploads")
    suspend fun upload(
        @Part("kind") kind: RequestBody,
        @Part("product_id") productId: RequestBody?,
        @Part("booking_id") bookingId: RequestBody?,
        @Part("spin") spin: RequestBody?,
        @Part file: MultipartBody.Part,
    ): UploadDto

    // Listings
    @GET("listings") suspend fun myListings(): ItemsDto<MyListingDto>
    @POST("listings") suspend fun createListing(): IdDto
    @GET("listings/{id}") suspend fun listing(@Path("id") id: String): ListingDetailDto
    @PATCH("listings/{id}") suspend fun updateListing(@Path("id") id: String, @Body body: UpdateListingRequest): OkDto
    @DELETE("listings/{id}") suspend fun deleteListing(@Path("id") id: String): OkDto
    @POST("listings/{id}/analyze") suspend fun analyze(@Path("id") id: String): ListingDraftDto
    @POST("listings/{id}/description") suspend fun describe(@Path("id") id: String): DescriptionDto
    @POST("listings/{id}/submit") suspend fun submit(@Path("id") id: String): SubmitDto
    @POST("listings/{id}/pause") suspend fun pause(@Path("id") id: String, @Body body: PauseRequest): OkDto
    @POST("listings/{id}/blocks") suspend fun addBlock(@Path("id") id: String, @Body body: BlockRequest): OkDto
    @DELETE("listings/{id}/blocks/{blockId}") suspend fun removeBlock(@Path("id") id: String, @Path("blockId") blockId: String): OkDto
    @DELETE("listings/{id}/media/{mediaId}") suspend fun removeMedia(@Path("id") id: String, @Path("mediaId") mediaId: String): OkDto
    @POST("listings/{id}/renders") suspend fun render(@Path("id") id: String, @Body body: RenderRequest): RenderDto
    @POST("renders/{id}/retry") suspend fun retryRender(@Path("id") id: String): OkDto

    // Bookings
    @GET("bookings") suspend fun bookings(@Query("role") role: String, @Query("page") page: Int): PageDto<BookingSummaryDto>
    @POST("bookings") suspend fun createBooking(@Body body: CreateBookingRequest): CreateBookingDto
    @GET("bookings/{id}") suspend fun booking(@Path("id") id: String): BookingDetailDto
    @POST("bookings/{id}/accept") suspend fun accept(@Path("id") id: String): OkDto
    @POST("bookings/{id}/decline") suspend fun decline(@Path("id") id: String, @Body body: ReasonRequest): OkDto
    @POST("bookings/{id}/cancel") suspend fun cancel(@Path("id") id: String, @Body body: ReasonRequest): OkDto
    @POST("bookings/{id}/payment") suspend fun startPayment(@Path("id") id: String): PaymentStartDto
    @POST("bookings/{id}/payment/sandbox") suspend fun sandboxPay(@Path("id") id: String, @Body body: SandboxPayRequest): OkDto
    @POST("bookings/{id}/handover") suspend fun handover(@Path("id") id: String, @Body body: ConditionRequest): OkDto
    @POST("bookings/{id}/return") suspend fun returnItem(@Path("id") id: String, @Body body: ConditionRequest): OkDto
    @POST("bookings/{id}/complete") suspend fun complete(@Path("id") id: String): OkDto
    @POST("bookings/{id}/claims") suspend fun raiseClaim(@Path("id") id: String, @Body body: ClaimRequest): OkDto
    @POST("bookings/{id}/appeal") suspend fun appeal(@Path("id") id: String, @Body body: AppealRequest): OkDto
    @POST("bookings/{id}/reviews") suspend fun review(@Path("id") id: String, @Body body: ReviewRequest): OkDto
    @GET("bookings/{id}/messages") suspend fun messages(@Path("id") id: String): MessagesDto
    @POST("bookings/{id}/messages") suspend fun sendMessage(@Path("id") id: String, @Body body: SendMessageRequest): OkDto
    @POST("claims/{id}/respond") suspend fun respondClaim(@Path("id") id: String, @Body body: ClaimResponseRequest): OkDto
    @POST("claims/{id}/withdraw") suspend fun withdrawClaim(@Path("id") id: String): OkDto
}
