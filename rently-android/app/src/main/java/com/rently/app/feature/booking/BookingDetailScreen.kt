package com.rently.app.feature.booking

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.core.net.toUri
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.Avatar
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ConfirmDialog
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.KeyValue
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PhotoStrip
import com.rently.app.core.designsystem.PriceBreakdown
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.RatingText
import com.rently.app.core.designsystem.ReasonDialog
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.SecondaryButton
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.designsystem.StatusChip
import com.rently.app.core.designsystem.VerifiedBadge
import com.rently.app.core.designsystem.WidthClass
import com.rently.app.core.designsystem.widthClass
import com.rently.app.core.network.BookingDetailDto
import com.rently.app.core.network.ClaimDto
import com.rently.app.core.network.ConditionRecordDto
import com.rently.app.core.ui.Load
import com.rently.app.core.util.Dates
import com.rently.app.core.util.Money
import com.rently.app.core.util.boolean
import com.rently.app.core.util.string
import com.rently.app.core.util.stringList
import com.rently.app.domain.ActionKind
import com.rently.app.domain.BookingActionUi
import com.rently.app.domain.BookingStatus

data class BookingNav(
    val onBack: () -> Unit,
    val onPay: (String) -> Unit,
    val onCondition: (String, String) -> Unit,
    val onRaiseClaim: (String) -> Unit,
    val onRespondClaim: (String, String) -> Unit,
    val onReview: (String, String) -> Unit,
    val onChat: (String, String) -> Unit,
    val onOpenProduct: (String) -> Unit,
    val onOpenUser: (String) -> Unit,
)

private enum class Dialog { Decline, Cancel, Inspect, Appeal, Withdraw }

@Composable
fun BookingDetailScreen(nav: BookingNav, vm: BookingDetailViewModel = hiltViewModel()) {
    val detail by vm.detail.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var dialog by remember { mutableStateOf<Dialog?>(null) }
    CollectMessages(vm.messages)
    LifecycleResumeEffect(Unit) {
        vm.load()
        onPauseOrDispose { }
    }

    RentlyScaffold(topBar = { BackTopBar("Booking", nav.onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = detail) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, { vm.load(true) }, offline = s.offline)
                is Load.Ready -> {
                    val d = s.data
                    val actions = vm.actions(d)
                    val onAction: (BookingActionUi) -> Unit = { a ->
                        when (a.kind) {
                            ActionKind.Accept -> vm.accept()
                            ActionKind.Decline -> dialog = Dialog.Decline
                            ActionKind.Cancel -> dialog = Dialog.Cancel
                            ActionKind.Pay -> nav.onPay(d.booking.id)
                            ActionKind.RecordHandover -> nav.onCondition(d.booking.id, "handover")
                            ActionKind.RecordReturn -> nav.onCondition(d.booking.id, "return")
                            ActionKind.InspectReturn -> dialog = Dialog.Inspect
                            ActionKind.RespondClaim -> d.claims.firstOrNull { it.resolutionStatus == "open" }?.let { nav.onRespondClaim(d.booking.id, it.id) }
                            ActionKind.WithdrawClaim -> dialog = Dialog.Withdraw
                            ActionKind.Appeal -> dialog = Dialog.Appeal
                            ActionKind.Review -> a.reviewType?.let { nav.onReview(d.booking.id, it) }
                        }
                    }
                    if (widthClass() == WidthClass.Expanded) {
                        Row(Modifier.fillMaxSize().padding(horizontal = 24.dp), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                            Column(Modifier.weight(1.3f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                                MainColumn(d, actions, busy, onAction, nav)
                            }
                            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                                SideColumn(d)
                            }
                        }
                    } else {
                        Column(
                            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).testTag("booking_detail"),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            MainColumn(d, actions, busy, onAction, nav)
                            SideColumn(d)
                            Spacer(Modifier.height(24.dp))
                        }
                    }
                }
            }
        }
    }

    when (dialog) {
        Dialog.Decline -> ReasonDialog(
            "Decline this request?", "The renter is told the dates don't work. Add a short, polite reason (optional).",
            "Reason", "Decline", vm::decline, { dialog = null },
        )
        Dialog.Cancel -> ReasonDialog(
            "Cancel this booking?", "Refunds follow the cancellation policy shown on the booking.",
            "Reason", "Cancel booking", vm::cancel, { dialog = null },
        )
        Dialog.Appeal -> ReasonDialog(
            "Appeal the decision", "Tell us why this booking should be reconsidered (at least 10 characters).",
            "Your message", "Send appeal", vm::appeal, { dialog = null }, minLength = 10, destructive = false,
        )
        Dialog.Withdraw -> ConfirmDialog(
            "Withdraw your claim?", "The full deposit will be released to the renter.", "Withdraw",
            onConfirm = { (detail as? Load.Ready)?.data?.claims?.firstOrNull { it.raisedByMe }?.let { vm.withdrawClaim(it.id) } },
            onDismiss = { dialog = null }, destructive = true,
        )
        Dialog.Inspect -> InspectDialog(
            onAllGood = { vm.completeWithoutIssues() },
            onClaim = { (detail as? Load.Ready)?.data?.let { nav.onRaiseClaim(it.booking.id) } },
            onDismiss = { dialog = null },
        )
        null -> Unit
    }
}

@Composable
private fun InspectDialog(onAllGood: () -> Unit, onClaim: () -> Unit, onDismiss: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Inspect the return") },
        text = {
            Text("Compare the item with the handover photos. If everything is fine, complete the rental and the deposit is released. If something is damaged or missing, raise a claim with photos.")
        },
        confirmButton = { TextButton(onClick = { onAllGood(); onDismiss() }) { Text("All good, complete") } },
        dismissButton = { TextButton(onClick = { onClaim(); onDismiss() }) { Text("Raise a claim", color = MaterialTheme.colorScheme.error) } },
    )
}

@Composable
private fun ColumnScope.MainColumn(d: BookingDetailDto, actions: List<BookingActionUi>, busy: Boolean, onAction: (BookingActionUi) -> Unit, nav: BookingNav) {
    val b = d.booking
    Row(Modifier.clip(MaterialTheme.shapes.medium).clickable { nav.onOpenProduct(b.productId) }, verticalAlignment = Alignment.CenterVertically) {
        NetImage(d.product.coverUrl, null, Modifier.size(72.dp).clip(MaterialTheme.shapes.medium))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(d.product.name.orEmpty(), style = MaterialTheme.typography.titleMedium)
            StatusChip(b.status)
        }
    }
    RentlyCard {
        KeyValue("Pickup", Dates.dateTime(b.startAt))
        KeyValue("Return", Dates.dateTime(b.endAt))
        Dates.parse(b.startAt)?.let { s -> Dates.parse(b.endAt)?.let { e -> KeyValue("Duration", Dates.duration(s, e)) } }
        KeyValue("Handover", BookingStatus.fulfilmentLabel(b.fulfilmentMethod))
        KeyValue("You are the", if (d.party == "owner") "Owner" else "Renter")
        b.renterNote?.takeIf { it.isNotBlank() }?.let { KeyValue("Renter's note", it) }
        b.cancellationReason?.takeIf { it.isNotBlank() }?.let { KeyValue("Cancellation reason", it) }
    }

    if (b.requiresManualReview) {
        NoteCard(
            "Rently is reviewing this request",
            (b.reviewReasons + b.howToImprove.map { "Tip: $it" }).joinToString("\n").ifEmpty { "A quick safety check is needed before this booking can continue." },
            tone = NoteTone.Warning,
        )
    }
    if (d.paymentSandbox && b.status in setOf("OWNER_ACCEPTED", "PAYMENT_PENDING")) {
        NoteCard("Sandbox payments", "This server uses a test payment provider. No real money is charged.", tone = NoteTone.Info)
    }

    if (actions.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.testTag("booking_actions")) {
            actions.forEach { a ->
                if (a.primary) PrimaryButton(a.label, { onAction(a) }, Modifier.fillMaxWidth(), loading = busy && a.kind == ActionKind.Accept)
                else SecondaryButton(a.label, { onAction(a) }, Modifier.fillMaxWidth(), enabled = !busy, destructive = a.destructive)
            }
        }
    }

    d.otherParty?.let { other ->
        RentlyCard(onClick = { nav.onOpenUser(other.id) }) {
            Text(if (d.party == "owner") "Renter" else "Owner", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Avatar(other.displayName, other.avatarUrl)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(other.displayName, style = MaterialTheme.typography.titleSmall)
                    RatingText(d.otherReputation?.avgRating, d.otherReputation?.reviewCount ?: 0)
                }
            }
            Spacer(Modifier.height(8.dp))
            @OptIn(ExperimentalLayoutApi::class)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                VerifiedBadge("Phone", other.phoneVerified)
                VerifiedBadge("ID", other.identityVerified)
            }
            if (d.party != null) {
                Spacer(Modifier.height(12.dp))
                OutlinedButton(onClick = { nav.onChat(b.id, d.product.name.orEmpty()) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.AutoMirrored.Outlined.Chat, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Message ${other.displayName.substringBefore(' ')}")
                }
            }
        }
    }

    PickupCard(d)

    if (d.records.isNotEmpty()) {
        SectionTitle("Condition records")
        d.records.forEach { RecordCard(it, d.party) }
    }
    if (d.claims.isNotEmpty()) {
        SectionTitle("Claims")
        d.claims.forEach { ClaimCard(it) }
    }
}

@Composable
private fun PickupCard(d: BookingDetailDto) {
    val context = LocalContext.current
    val p = d.pickup
    when {
        p != null -> RentlyCard {
            Text("Pickup address", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            Text(listOfNotNull(p.addressLine, p.landmark, p.locality, p.pincode).joinToString(", "), style = MaterialTheme.typography.bodyMedium)
            if (p.lat != null && p.lng != null) {
                TextButton(onClick = {
                    val label = Uri.encode(d.product.name.orEmpty())
                    val uri = "geo:${p.lat},${p.lng}?q=${p.lat},${p.lng}($label)".toUri()
                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                }) {
                    Icon(Icons.Outlined.Map, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Open in maps")
                }
            }
        }
        BookingStatus.isOpen(d.booking.status) && !d.contactSharing ->
            NoteCard(null, "The exact address and contact details are shared once the booking is confirmed and paid.", tone = NoteTone.Info)
    }
}

@Composable
private fun RecordCard(r: ConditionRecordDto, viewerParty: String?) {
    RentlyCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "${if (r.stage == "handover") "Handover" else "Return"} · ${if (r.party == viewerParty) "You" else r.party.replaceFirstChar { it.uppercase() }}",
                style = MaterialTheme.typography.titleSmall,
                modifier = Modifier.weight(1f),
            )
            Text(Dates.shortDateTime(r.createdAt), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Spacer(Modifier.height(8.dp))
        if (r.evidenceUrls.isNotEmpty()) PhotoStrip(r.evidenceUrls, label = "Evidence photo")
        val c = r.checklistData
        Spacer(Modifier.height(8.dp))
        c.boolean("conditionMatchesListing", "condition_matches_listing")?.let {
            KeyValue("Matches listing", if (it) "Yes" else "No, see notes")
        }
        c.string("visibleDamage", "visible_damage")?.takeIf { it.isNotBlank() }?.let { KeyValue("Visible damage", it) }
        c.stringList("accessoriesPresent", "accessories_present").takeIf { it.isNotEmpty() }?.let { KeyValue("Accessories present", it.joinToString(", ")) }
        c.string("identifyingDetails", "identifying_details")?.takeIf { it.isNotBlank() }?.let { KeyValue("Identifying details", it) }
        c.string("notes")?.takeIf { it.isNotBlank() }?.let { KeyValue("Notes", it) }
    }
}

@Composable
private fun ClaimCard(c: ClaimDto) {
    RentlyCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(c.typeLabel.ifEmpty { c.claimType }, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
            Surface(shape = CircleShape, color = MaterialTheme.colorScheme.secondaryContainer) {
                Text(c.resolutionStatus.replace('_', ' '), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp))
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(c.description, style = MaterialTheme.typography.bodyMedium)
        KeyValue("Estimated cost", Money.format(c.estimatedCostPaise))
        c.resolutionAmountPaise?.let { KeyValue("Resolved amount", Money.format(it)) }
        c.resolutionNote?.let { KeyValue("Decision", it) }
        if (c.evidenceUrls.isNotEmpty()) PhotoStrip(c.evidenceUrls, label = "Claim photo")
        c.renterResponse?.let {
            HorizontalDivider(Modifier.padding(vertical = 8.dp))
            KeyValue("Renter response", if (it == "accept") "Accepted" else "Contested")
            c.renterResponseText?.takeIf { t -> t.isNotBlank() }?.let { t -> Text(t, style = MaterialTheme.typography.bodyMedium) }
            if (c.renterEvidenceUrls.isNotEmpty()) PhotoStrip(c.renterEvidenceUrls, label = "Renter photo")
        }
    }
}

@Composable
private fun ColumnScope.SideColumn(d: BookingDetailDto) {
    val b = d.booking
    RentlyCard {
        Text("Payment summary", style = MaterialTheme.typography.titleSmall)
        Spacer(Modifier.height(10.dp))
        PriceBreakdown(b.lines, "Total", b.totalAmountPaise)
        b.ownerPayoutPaise?.let {
            Spacer(Modifier.height(8.dp))
            KeyValue("Your payout (after commission)", Money.format(it))
        }
    }
    if (d.payments.isNotEmpty()) {
        RentlyCard {
            Text("Payments", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            d.payments.forEach { p ->
                KeyValue(
                    "${p.paymentType.replace('_', ' ').replaceFirstChar { it.uppercase() }}${if (p.isSandbox) " (sandbox)" else ""}",
                    "${Money.format(p.amountPaise)} · ${p.paymentStatus}",
                )
            }
        }
    }
    if (d.history.isNotEmpty()) {
        RentlyCard {
            Text("Timeline", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            d.history.forEach { h ->
                Row(Modifier.padding(vertical = 4.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(BookingStatus.label(h.toStatus), style = MaterialTheme.typography.bodyMedium)
                        h.note?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    Text(Dates.shortDateTime(h.createdAt), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}
