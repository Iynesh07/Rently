package com.rently.app.feature.product

import android.content.Intent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.Avatar
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.KeyValue
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.Pill
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.ProductCard
import com.rently.app.core.designsystem.RatingText
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTheme
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.designsystem.VerifiedBadge
import com.rently.app.core.designsystem.WidthClass
import com.rently.app.core.designsystem.formatRating
import com.rently.app.core.designsystem.widthClass
import com.rently.app.core.network.ProductDetailDto
import com.rently.app.core.network.ProductSummaryDto
import com.rently.app.core.network.ReviewDto
import com.rently.app.core.ui.Load
import com.rently.app.core.util.Dates
import com.rently.app.core.util.Money
import com.rently.app.core.util.displayText
import com.rently.app.domain.BookingStatus
import com.rently.app.feature.common.ReportDialog

@Composable
fun ProductScreen(
    onBack: () -> Unit,
    onRequest: (String) -> Unit,
    onOpenOwner: (String) -> Unit,
    onOpenProduct: (String) -> Unit,
    onEditListing: (String) -> Unit,
    onSignIn: () -> Unit,
    vm: ProductViewModel = hiltViewModel(),
) {
    val detail by vm.detail.collectAsStateWithLifecycle()
    val similar by vm.similar.collectAsStateWithLifecycle()
    val saved by vm.saved.collectAsStateWithLifecycle()
    val session by vm.session.collectAsStateWithLifecycle()
    var menu by remember { mutableStateOf(false) }
    var report by remember { mutableStateOf(false) }
    val context = LocalContext.current
    CollectMessages(vm.messages)

    RentlyScaffold(
        topBar = {
            BackTopBar("", onBack) {
                IconButton(onClick = vm::toggleSave) {
                    Icon(
                        if (saved) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                        contentDescription = if (saved) "Remove from saved" else "Save item",
                        tint = if (saved) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                    )
                }
                IconButton(onClick = {
                    val name = (detail as? Load.Ready)?.data?.product?.name.orEmpty()
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, "$name on Rently: ${vm.shareUrl()}")
                    }
                    context.startActivity(Intent.createChooser(send, "Share item"))
                }) { Icon(Icons.Outlined.Share, contentDescription = "Share") }
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Outlined.MoreVert, contentDescription = "More options") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(
                            text = { Text("Report listing") },
                            leadingIcon = { Icon(Icons.Outlined.Flag, contentDescription = null) },
                            onClick = { menu = false; if (session == null) onSignIn() else report = true },
                        )
                    }
                }
            }
        },
        bottomBar = {
            (detail as? Load.Ready)?.data?.let { d ->
                BookBar(d, signedIn = session != null, onRequest = { if (session == null) onSignIn() else onRequest(d.product.id) }, onEdit = { onEditListing(d.product.id) })
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = detail) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, vm::load, offline = s.offline)
                is Load.Ready -> ProductContent(s.data, similar, vm::media, onOpenOwner, onOpenProduct)
            }
        }
    }
    if (report) ReportDialog("this listing", vm::report) { report = false }
}

@Composable
private fun ProductContent(
    d: ProductDetailDto,
    similar: List<ProductSummaryDto>,
    resolve: (String?) -> String?,
    onOpenOwner: (String) -> Unit,
    onOpenProduct: (String) -> Unit,
) {
    val wide = widthClass() == WidthClass.Expanded
    if (wide) {
        Row(Modifier.fillMaxSize().padding(horizontal = 24.dp), horizontalArrangement = Arrangement.spacedBy(32.dp)) {
            Column(Modifier.weight(1.1f).verticalScroll(rememberScrollState())) {
                MediaGallery(d.media, resolve, Modifier.clip(MaterialTheme.shapes.large))
                Spacer(Modifier.height(24.dp))
                Reviews(d)
            }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                Details(d, onOpenOwner)
                Similar(similar, onOpenProduct)
                Spacer(Modifier.height(24.dp))
            }
        }
    } else {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).testTag("product_detail")) {
            MediaGallery(d.media, resolve)
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                Details(d, onOpenOwner)
                Reviews(d)
                Similar(similar, onOpenProduct)
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Details(d: ProductDetailDto, onOpenOwner: (String) -> Unit) {
    val p = d.product
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                d.category?.let { Pill(it.name, MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer) }
                p.condition?.let { Pill(conditionLabel(it), MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
            }
            Text(p.name.orEmpty(), style = MaterialTheme.typography.headlineSmall)
            listOfNotNull(p.brand, p.model).takeIf { it.isNotEmpty() }?.let {
                Text(it.joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                RatingText(d.productReputation?.avgRating, d.productReputation?.reviewCount ?: 0)
                Spacer(Modifier.width(12.dp))
                Text(
                    listOfNotNull(d.locality, d.distanceKm?.let { "${formatRating(it)} km away (approx.)" }).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        RentlyCard {
            Text("Pricing", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            p.priceHourPaise?.let { KeyValue("Per hour", Money.format(it)) }
            p.priceDayPaise?.let { KeyValue("Per day", Money.format(it)) }
            p.priceWeekPaise?.let { KeyValue("Per week", Money.format(it)) }
            p.priceMonthPaise?.let { KeyValue("Per month", Money.format(it)) }
            KeyValue("Refundable deposit", Money.format(p.securityDepositPaise ?: 0))
            p.lateFeePerDayPaise?.takeIf { it > 0 }?.let { KeyValue("Late fee per day", Money.format(it)) }
            p.cleaningFeePaise?.takeIf { it > 0 }?.let { KeyValue("Cleaning fee", Money.format(it)) }
            KeyValue("Rental length", durationRange(p.minDurationHours, p.maxDurationHours))
        }

        d.owner?.let { owner ->
            RentlyCard(onClick = { onOpenOwner(owner.id) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Avatar(owner.displayName, owner.avatarUrl, 48.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(owner.businessName ?: owner.displayName, style = MaterialTheme.typography.titleSmall)
                        Text("Member since ${Dates.monthYear(owner.memberSince)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    RatingText(d.ownerReputation?.avgRating, d.ownerReputation?.reviewCount ?: 0)
                }
                Spacer(Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    VerifiedBadge("Email", owner.emailVerified)
                    VerifiedBadge("Phone", owner.phoneVerified)
                    VerifiedBadge("ID", owner.identityVerified)
                }
                if (d.documentedHandovers > 0) {
                    Spacer(Modifier.height(8.dp))
                    Text("${d.documentedHandovers} photo-documented handovers", style = MaterialTheme.typography.labelMedium, color = RentlyTheme.extended.success)
                }
            }
        }

        p.description?.takeIf { it.isNotBlank() }?.let {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SectionTitle("About this item")
                Text(it, style = MaterialTheme.typography.bodyLarge)
            }
        }

        if (d.attributes.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SectionTitle("Specifications")
                d.attributes.groupBy { it.group }.forEach { (group, attrs) ->
                    Text(group, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
                    attrs.forEach { a ->
                        val suffix = if (a.source == "ai" && a.verification != "owner_confirmed") " (AI-suggested)" else ""
                        KeyValue(a.label, a.value.displayText().ifEmpty { "—" } + suffix)
                    }
                }
            }
        }

        if (p.accessories.isNotEmpty() || !p.existingDamage.isNullOrBlank()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SectionTitle("Included and condition")
                if (p.accessories.isNotEmpty()) KeyValue("Included", p.accessories.joinToString(", "))
                p.existingDamage?.takeIf { it.isNotBlank() }?.let { KeyValue("Known wear or damage", it) }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionTitle("Availability")
            if (d.busy.isEmpty()) {
                Text("No bookings in the next 90 days.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                d.busy.take(8).forEach { b ->
                    KeyValue(if (b.kind == "booked") "Booked" else "Unavailable", Dates.range(b.startAt, b.endAt))
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionTitle("Handover")
            p.fulfilmentOptions.forEach { Text("• ${BookingStatus.fulfilmentLabel(it)}", style = MaterialTheme.typography.bodyMedium) }
            p.deliveryFeePaise?.takeIf { it > 0 && p.fulfilmentOptions.any { f -> f != "renter_pickup" } }?.let {
                Text("Delivery fee ${Money.format(it)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text("The exact pickup address is shared after the booking is confirmed and paid.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        d.cancellationCopy?.let { NoteCard("Cancellation policy", it, tone = NoteTone.Info) }
        d.category?.regulatoryNotes?.let { NoteCard("Before you rent", it, tone = NoteTone.Warning) }
    }
}

@Composable
private fun Reviews(d: ProductDetailDto) {
    val reviews = d.productReviews + d.ownerReviews
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionTitle("Reviews")
        if (reviews.isEmpty()) {
            Text("No reviews yet. Reviews appear after completed rentals.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        reviews.take(8).forEach { ReviewItem(it) }
    }
}

@Composable
fun ReviewItem(r: ReviewDto) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(r.reviewerName, null, 32.dp)
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(r.reviewerName ?: "Rently member", style = MaterialTheme.typography.labelLarge)
                Text(
                    "${reviewTypeLabel(r.reviewType)} · ${Dates.date(r.createdAt)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            RatingText(r.rating, 1)
        }
        r.reviewText?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
        HorizontalDivider(Modifier.padding(top = 6.dp))
    }
}

@Composable
private fun Similar(items: List<ProductSummaryDto>, onOpen: (String) -> Unit) {
    if (items.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionTitle("Similar nearby")
        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(items, key = { it.id }) { ProductCard(it, onClick = { onOpen(it.id) }, modifier = Modifier.width(176.dp)) }
        }
    }
}

@Composable
private fun BookBar(d: ProductDetailDto, signedIn: Boolean, onRequest: () -> Unit, onEdit: () -> Unit) {
    Surface(tonalElevation = 3.dp, shadowElevation = 8.dp) {
        Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(Money.perUnit(d.product.rentalPricePaise, d.product.rentalUnit), style = MaterialTheme.typography.titleMedium)
                Text("+ ${Money.format(d.product.securityDepositPaise ?: 0)} refundable deposit", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            when {
                d.isOwner -> PrimaryButton("Edit listing", onEdit)
                else -> PrimaryButton(if (signedIn) "Request to rent" else "Sign in to rent", onRequest, Modifier.testTag("request_button"))
            }
        }
    }
}

fun conditionLabel(c: String): String = when (c) {
    "new" -> "New"
    "like_new" -> "Like new"
    "good" -> "Good"
    "fair" -> "Fair"
    "worn" -> "Well used"
    else -> c
}

private fun reviewTypeLabel(t: String?): String = when (t) {
    "product" -> "About the item"
    "renter_to_owner" -> "About the owner"
    "owner_to_renter" -> "About the renter"
    else -> "Review"
}

fun durationRange(minHours: Int?, maxHours: Int?): String {
    fun fmt(h: Int): String = when {
        h % 24 == 0 && h >= 24 -> "${h / 24} day${if (h / 24 == 1) "" else "s"}"
        else -> "$h hour${if (h == 1) "" else "s"}"
    }
    return when {
        minHours != null && maxHours != null -> "${fmt(minHours)} to ${fmt(maxHours)}"
        minHours != null -> "At least ${fmt(minHours)}"
        else -> "Flexible"
    }
}
