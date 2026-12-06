package com.rently.app.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Wire models for the Rently REST API (/api/v1). JSON keys are snake_case; the shared Json instance maps them to
// camelCase properties. Nullable fields default to null so additive server changes never break older clients.

// ---------- Common ----------

@Serializable data class OkDto(val ok: Boolean = true, val message: String? = null)

@Serializable data class ApiErrorBody(val error: ApiErrorDetail? = null)

@Serializable data class ApiErrorDetail(val code: String? = null, val message: String? = null, val fields: Map<String, String>? = null)

@Serializable data class PageDto<T>(
    val items: List<T> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val pageSize: Int? = null,
    val hasMore: Boolean = false,
)

@Serializable data class ItemsDto<T>(val items: List<T> = emptyList())

@Serializable data class IdDto(val id: String)

// ---------- Auth ----------

@Serializable data class LoginRequest(val email: String, val password: String)
@Serializable data class SignUpRequest(val email: String, val password: String, val fullName: String)
@Serializable data class EmailRequest(val email: String)
@Serializable data class OtpVerifyRequest(val email: String, val token: String, val type: String = "email")
@Serializable data class ResetPasswordRequest(val email: String, val token: String, val password: String)
@Serializable data class RefreshRequest(val refreshToken: String)

@Serializable data class SessionDto(
    val accessToken: String,
    val refreshToken: String,
    val expiresAt: Long,
    val userId: String,
    val email: String? = null,
)

// ---------- Config & location ----------

@Serializable data class ConfigDto(
    val apiVersion: Int = 1,
    val localities: List<LocalityDto> = emptyList(),
    val categories: List<CategoryDto> = emptyList(),
    val fees: FeesDto = FeesDto(),
    val requireListingReview: Boolean = true,
    val launchMessage: String? = null,
    val payment: PaymentConfigDto = PaymentConfigDto(),
    val ai: AiConfigDto = AiConfigDto(),
    val cancellationPolicies: Map<String, String> = emptyMap(),
    val conditions: Map<String, String> = emptyMap(),
    val videoTemplates: List<VideoTemplateDto> = emptyList(),
)

@Serializable data class LocalityDto(
    val id: String,
    val name: String,
    val slug: String = "",
    val city: String = "",
    val pincodes: List<String> = emptyList(),
    val radiusKm: Double = 5.0,
    val isEnabled: Boolean = false,
    val lat: Double? = null,
    val lng: Double? = null,
)

@Serializable data class CategoryDto(
    val id: String,
    val name: String,
    val slug: String,
    val description: String? = null,
    val icon: String? = null,
    val isActive: Boolean = true,
    val requiresAdminEnablement: Boolean = false,
    val regulatoryNotes: String? = null,
    val pricingUnits: List<String> = listOf("day"),
    val cleaningSupported: Boolean = false,
    val fields: List<CategoryFieldDto> = emptyList(),
)

@Serializable data class CategoryFieldDto(
    val key: String,
    val label: String,
    val type: String = "text",
    val unit: String? = null,
    val options: List<String> = emptyList(),
    val required: Boolean = false,
    val ai: String = "never",
    val visibility: String = "public",
    val group: String = "Details",
    val question: String? = null,
)

@Serializable data class FeesDto(val commissionPercent: Double = 0.0, val serviceFeePercent: Double = 0.0)
@Serializable data class PaymentConfigDto(val provider: String = "mock", val sandbox: Boolean = true)
@Serializable data class AiConfigDto(val provider: String = "mock", val configured: Boolean = false)
@Serializable data class VideoTemplateDto(val id: String, val label: String, val description: String = "")

@Serializable data class LatLngRequest(val lat: Double, val lng: Double)
@Serializable data class NamedRef(val id: String, val name: String)
@Serializable data class LocationResolveDto(val inServiceArea: Boolean, val locality: NamedRef? = null, val message: String? = null)

// ---------- Products ----------

@Serializable data class ProductSummaryDto(
    val id: String,
    val name: String,
    val brand: String? = null,
    val model: String? = null,
    val categorySlug: String? = null,
    val categoryName: String? = null,
    val rentalPricePaise: Long? = null,
    val rentalUnit: String? = null,
    val securityDepositPaise: Long? = null,
    val condition: String? = null,
    val localityName: String? = null,
    val distanceKm: Double? = null,
    val ownerId: String? = null,
    val ownerName: String? = null,
    val ownerRating: Double? = null,
    val ownerReviewCount: Int = 0,
    val productRating: Double? = null,
    val productReviewCount: Int = 0,
    val completedRentals: Int = 0,
    val primaryImageUrl: String? = null,
    val hasVideo: Boolean = false,
    val hasSpin360: Boolean = false,
    val fulfilmentOptions: List<String> = emptyList(),
    val publishedAt: String? = null,
)

@Serializable data class ProductDto(
    val id: String,
    val ownerId: String? = null,
    val categoryId: String? = null,
    val name: String? = null,
    val description: String? = null,
    val brand: String? = null,
    val model: String? = null,
    val condition: String? = null,
    val productAgeMonths: Int? = null,
    val originalValuePaise: Long? = null,
    val estimatedValuePaise: Long? = null,
    val rentalPricePaise: Long? = null,
    val rentalUnit: String? = null,
    val priceHourPaise: Long? = null,
    val priceDayPaise: Long? = null,
    val priceWeekPaise: Long? = null,
    val priceMonthPaise: Long? = null,
    val minDurationHours: Int? = null,
    val maxDurationHours: Int? = null,
    val securityDepositPaise: Long? = null,
    val lateFeePerDayPaise: Long? = null,
    val cleaningFeePaise: Long? = null,
    val cleaningResponsibility: String? = null,
    val fulfilmentOptions: List<String> = emptyList(),
    val deliveryFeePaise: Long? = null,
    val cancellationPolicy: String? = null,
    val accessories: List<String> = emptyList(),
    val existingDamage: String? = null,
    val status: String? = null,
    val localityId: String? = null,
    val locationId: String? = null,
    val approxLat: Double? = null,
    val approxLng: Double? = null,
    val aiAssisted: Boolean? = null,
    val wizardStep: Int? = null,
    val publishedAt: String? = null,
    val viewCount: Int? = null,
    val moderationNote: String? = null,
    val updatedAt: String? = null,
)

@Serializable data class MediaDto(
    val id: String,
    val mediaType: String = "image",
    val sourceType: String = "original_photo",
    val mediaUrl: String,
    val thumbnailUrl: String? = null,
    val caption: String? = null,
    val displayOrder: Int = 0,
)

@Serializable data class AttributeDto(
    val key: String,
    val label: String,
    val value: JsonElement? = null,
    val type: String = "text",
    val group: String = "Details",
    val source: String? = null,
    val verification: String? = null,
)

@Serializable data class PublicProfileDto(
    val id: String,
    val displayName: String = "Rently member",
    val avatarUrl: String? = null,
    val bio: String? = null,
    val accountType: String? = null,
    val emailVerified: Boolean = false,
    val phoneVerified: Boolean = false,
    val identityVerified: Boolean = false,
    val memberSince: String? = null,
    val homeLocality: String? = null,
    val businessName: String? = null,
    val businessVerified: Boolean? = null,
)

@Serializable data class ReputationDto(
    val completedRentals: Int = 0,
    val avgRating: Double? = null,
    val reviewCount: Int = 0,
    val onTimeReturnRate: Double? = null,
)

@Serializable data class ReviewDto(
    val id: String,
    val rating: Double = 0.0,
    val criteria: Map<String, Double>? = null,
    val reviewText: String? = null,
    val reviewType: String? = null,
    val createdAt: String? = null,
    val reviewerId: String? = null,
    val reviewerName: String? = null,
)

@Serializable data class BusyRangeDto(val startAt: String, val endAt: String, val kind: String = "booked")

@Serializable data class CategoryRefDto(val id: String, val name: String, val slug: String, val regulatoryNotes: String? = null)

@Serializable data class ProductDetailDto(
    val product: ProductDto,
    val category: CategoryRefDto? = null,
    val media: List<MediaDto> = emptyList(),
    val attributes: List<AttributeDto> = emptyList(),
    val owner: PublicProfileDto? = null,
    val ownerReputation: ReputationDto? = null,
    val productReputation: ReputationDto? = null,
    val locality: String? = null,
    val distanceKm: Double? = null,
    val documentedHandovers: Int = 0,
    val busy: List<BusyRangeDto> = emptyList(),
    val productReviews: List<ReviewDto> = emptyList(),
    val ownerReviews: List<ReviewDto> = emptyList(),
    val cancellationCopy: String? = null,
    val isOwner: Boolean = false,
)

@Serializable data class QuoteRequest(val start: String, val end: String, val fulfilment: String)

@Serializable data class PriceLineDto(val key: String, val label: String, val amountPaise: Long, val refundable: Boolean = false)

@Serializable data class QuoteDto(
    val available: Boolean,
    val unit: String? = null,
    val units: Double = 0.0,
    val unitPricePaise: Long = 0,
    val rentalPaise: Long = 0,
    val serviceFeePaise: Long = 0,
    val deliveryFeePaise: Long = 0,
    val cleaningFeePaise: Long = 0,
    val depositPaise: Long = 0,
    val chargesPaise: Long = 0,
    val totalPayablePaise: Long = 0,
    val lines: List<PriceLineDto> = emptyList(),
)

@Serializable data class PublicUserDto(
    val profile: PublicProfileDto,
    val ownerReputation: ReputationDto? = null,
    val renterReputation: ReputationDto? = null,
    val reviewsAsOwner: List<ReviewDto> = emptyList(),
    val reviewsAsRenter: List<ReviewDto> = emptyList(),
    val listings: List<ProductSummaryDto> = emptyList(),
)

// ---------- Me ----------

@Serializable data class BusinessDto(val name: String, val description: String? = null, val verificationStatus: String? = null)

@Serializable data class MeDto(
    val id: String,
    val email: String? = null,
    val fullName: String? = null,
    val avatarUrl: String? = null,
    val bio: String? = null,
    val role: String = "member",
    val accountType: String = "individual",
    val accountStatus: String = "active",
    val emailVerified: Boolean = false,
    val phone: String? = null,
    val phoneVerified: Boolean = false,
    val identityStatus: String = "unverified",
    val homeLocalityId: String? = null,
    val createdAt: String? = null,
    val deletionRequested: Boolean = false,
    val unreadNotifications: Int = 0,
    val ownerReputation: ReputationDto? = null,
    val renterReputation: ReputationDto? = null,
    val business: BusinessDto? = null,
)

@Serializable data class UpdateProfileRequest(val fullName: String, val bio: String?, val homeLocalityId: String?)
@Serializable data class PhoneRequest(val phone: String)
@Serializable data class PhoneSendDto(val ok: Boolean = true, val sandboxCode: String? = null)
@Serializable data class PhoneVerifyRequest(val phone: String, val code: String)
@Serializable data class BusinessRequest(val name: String, val description: String?)

@Serializable data class AddressDto(
    val id: String,
    val label: String = "",
    val addressLine: String = "",
    val landmark: String? = null,
    val pincode: String = "",
    val localityId: String? = null,
    val isDefault: Boolean = false,
)

@Serializable data class NotificationDto(
    val id: String,
    val notificationType: String = "general",
    val title: String,
    val body: String? = null,
    val link: String? = null,
    val readAt: String? = null,
    val createdAt: String,
)

@Serializable data class OwnerStatsDto(
    val pendingRequests: Int = 0,
    val confirmed: Int = 0,
    val active: Int = 0,
    val completed: Int = 0,
    val grossProceedsPaise: Long = 0,
    val listings: ListingCountsDto = ListingCountsDto(),
)

@Serializable data class ListingCountsDto(val published: Int = 0, val pendingReview: Int = 0, val draft: Int = 0, val paused: Int = 0)
@Serializable data class RenterStatsDto(val pending: Int = 0, val upcoming: Int = 0, val active: Int = 0, val past: Int = 0)
@Serializable data class DashboardDto(val owner: OwnerStatsDto = OwnerStatsDto(), val renter: RenterStatsDto = RenterStatsDto())

@Serializable data class ReportRequest(val targetType: String, val targetId: String, val reason: String, val details: String?)

@Serializable data class UploadDto(
    val ok: Boolean = true,
    val media: MediaDto? = null,
    val path: String? = null,
    val previewUrl: String? = null,
    val url: String? = null,
)

// ---------- Listings (owner) ----------

@Serializable data class MyListingDto(
    val id: String,
    val name: String? = null,
    val status: String = "draft",
    val rentalPricePaise: Long? = null,
    val rentalUnit: String? = null,
    val viewCount: Int = 0,
    val updatedAt: String? = null,
    val wizardStep: Int? = null,
    val moderationNote: String? = null,
    val coverUrl: String? = null,
)

@Serializable data class ListingCategoryDto(
    val id: String,
    val name: String,
    val slug: String,
    val pricingUnits: List<String> = listOf("day"),
    val cleaningSupported: Boolean = false,
)

@Serializable data class ListingAttributeDto(
    val attributeKey: String,
    val attributeValue: JsonElement? = null,
    val source: String? = null,
    val verificationStatus: String? = null,
    val confidence: String? = null,
    val isPrivate: Boolean = false,
)

@Serializable data class IssueDto(val step: Int, val message: String)

@Serializable data class BlockDto(val id: String, val startAt: String, val endAt: String, val availabilityStatus: String, val note: String? = null)

@Serializable data class RenderJobDto(
    val id: String,
    val templateId: String,
    val status: String,
    val progress: Double? = null,
    val error: String? = null,
    val createdAt: String? = null,
    val finishedAt: String? = null,
)

@Serializable data class ListingDetailDto(
    val product: ProductDto,
    val category: ListingCategoryDto? = null,
    val fields: List<CategoryFieldDto> = emptyList(),
    val media: List<MediaDto> = emptyList(),
    val attributes: List<ListingAttributeDto> = emptyList(),
    val issues: List<IssueDto> = emptyList(),
    val addresses: List<AddressDto> = emptyList(),
    val blocks: List<BlockDto> = emptyList(),
    val renderJobs: List<RenderJobDto> = emptyList(),
    val showcaseReady: Boolean = false,
)

@Serializable data class UpdateListingRequest(val section: String, val data: JsonObject)

@Serializable data class AttributeSuggestionDto(val value: JsonElement? = null, val confidence: String = "low", val evidence: String? = null)
@Serializable data class FieldQuestionDto(val key: String, val label: String, val question: String, val required: Boolean = false)

@Serializable data class ListingDraftDto(
    val category: String? = null,
    val categoryConfidence: String = "low",
    val productName: String? = null,
    val brand: String? = null,
    val brandConfidence: String = "low",
    val model: String? = null,
    val modelConfidence: String = "low",
    val colour: String? = null,
    val conditionSuggestion: String? = null,
    val visibleFeatures: List<String> = emptyList(),
    val visibleDefects: List<String> = emptyList(),
    val attributes: Map<String, AttributeSuggestionDto> = emptyMap(),
    val missingFields: List<String> = emptyList(),
    val questions: List<FieldQuestionDto> = emptyList(),
    val notes: List<String> = emptyList(),
    val provider: String = "mock",
    val isMock: Boolean = true,
)

@Serializable data class DescriptionDto(val description: String)
@Serializable data class SubmitDto(val status: String)
@Serializable data class PauseRequest(val paused: Boolean)
@Serializable data class BlockRequest(val start: String, val end: String, val status: String, val note: String?)
@Serializable data class RenderRequest(val templateId: String)
@Serializable data class RenderDto(val jobId: String)

// ---------- Bookings ----------

@Serializable data class BookingSummaryDto(
    val id: String,
    val bookingStatus: String,
    val startAt: String,
    val endAt: String,
    val totalAmountPaise: Long = 0,
    val ownerPayoutPaise: Long? = null,
    val depositAmountPaise: Long = 0,
    val createdAt: String? = null,
    val productId: String? = null,
    val productName: String = "",
    val coverUrl: String? = null,
)

@Serializable data class CreateBookingRequest(val productId: String, val start: String, val end: String, val fulfilment: String, val note: String?)
@Serializable data class CreateBookingDto(val bookingId: String, val manualReview: Boolean = false, val reasons: List<String> = emptyList())

@Serializable data class BookingDto(
    val id: String,
    val productId: String,
    val status: String,
    val startAt: String,
    val endAt: String,
    val rentalUnit: String? = null,
    val rentalUnits: Double? = null,
    val rentalAmountPaise: Long = 0,
    val depositAmountPaise: Long = 0,
    val serviceFeePaise: Long = 0,
    val deliveryFeePaise: Long = 0,
    val cleaningFeePaise: Long = 0,
    val totalAmountPaise: Long = 0,
    val ownerPayoutPaise: Long? = null,
    val fulfilmentMethod: String = "renter_pickup",
    val renterNote: String? = null,
    val cancellationReason: String? = null,
    val requiresManualReview: Boolean = false,
    val reviewReasons: List<String> = emptyList(),
    val howToImprove: List<String> = emptyList(),
    val lines: List<PriceLineDto> = emptyList(),
)

@Serializable data class BookingProductDto(
    val id: String? = null,
    val name: String? = null,
    val accessories: List<String> = emptyList(),
    val existingDamage: String? = null,
    val coverUrl: String? = null,
)

@Serializable data class PickupDto(
    val addressLine: String? = null,
    val landmark: String? = null,
    val pincode: String? = null,
    val locality: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
)

@Serializable data class PaymentDto(
    val id: String,
    val paymentType: String,
    val paymentStatus: String,
    val amountPaise: Long,
    val isSandbox: Boolean = false,
    val createdAt: String? = null,
)

@Serializable data class HistoryDto(val fromStatus: String? = null, val toStatus: String, val note: String? = null, val createdAt: String)

@Serializable data class ConditionRecordDto(
    val id: String,
    val stage: String,
    val party: String,
    val evidenceUrls: List<String> = emptyList(),
    val checklistData: JsonObject? = null,
    val confirmationStatus: String? = null,
    val createdAt: String? = null,
)

@Serializable data class ClaimDto(
    val id: String,
    val claimType: String,
    val typeLabel: String = "",
    val description: String = "",
    val estimatedCostPaise: Long = 0,
    val renterResponse: String? = null,
    val renterResponseText: String? = null,
    val resolutionStatus: String = "open",
    val resolutionAmountPaise: Long? = null,
    val resolutionNote: String? = null,
    val evidenceUrls: List<String> = emptyList(),
    val renterEvidenceUrls: List<String> = emptyList(),
    val raisedByMe: Boolean = false,
)

@Serializable data class CriterionDto(val key: String, val label: String)

@Serializable data class BookingDetailDto(
    val booking: BookingDto,
    val party: String? = null,
    val product: BookingProductDto = BookingProductDto(),
    val otherParty: PublicProfileDto? = null,
    val otherReputation: ReputationDto? = null,
    val pickup: PickupDto? = null,
    val payments: List<PaymentDto> = emptyList(),
    val history: List<HistoryDto> = emptyList(),
    val records: List<ConditionRecordDto> = emptyList(),
    val claims: List<ClaimDto> = emptyList(),
    val actions: List<String> = emptyList(),
    val reviewCriteria: Map<String, List<CriterionDto>> = emptyMap(),
    val contactSharing: Boolean = false,
    val paymentSandbox: Boolean = true,
)

@Serializable data class ReasonRequest(val reason: String)
@Serializable data class PaymentStartDto(val orderId: String, val amountPaise: Long, val provider: String, val sandbox: Boolean, val keyId: String? = null)
@Serializable data class SandboxPayRequest(val orderId: String, val outcome: String)

@Serializable data class ChecklistDto(
    val visibleDamage: String,
    val accessoriesPresent: List<String>,
    val identifyingDetails: String,
    val conditionMatchesListing: Boolean,
    val notes: String,
)

@Serializable data class ConditionRequest(val evidence: List<String>, val checklist: ChecklistDto)
@Serializable data class ClaimRequest(val claimType: String, val description: String, val amountRupees: String, val evidence: List<String>)
@Serializable data class ClaimResponseRequest(val response: String, val text: String, val evidence: List<String>)
@Serializable data class ReviewRequest(val type: String, val criteria: Map<String, Int>, val text: String)
@Serializable data class AppealRequest(val message: String)

@Serializable data class MessageDto(
    val id: String,
    val mine: Boolean,
    val content: String,
    val attachmentUrls: List<String> = emptyList(),
    val readAt: String? = null,
    val createdAt: String,
)

@Serializable data class MessagesDto(val items: List<MessageDto> = emptyList(), val closed: Boolean = false, val contactSharing: Boolean = false)
@Serializable data class SendMessageRequest(val content: String, val attachments: List<String>)
