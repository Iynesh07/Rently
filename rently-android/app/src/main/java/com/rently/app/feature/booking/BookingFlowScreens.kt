package com.rently.app.feature.booking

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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ContentWidth
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.KeyValue
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PhotoStrip
import com.rently.app.core.designsystem.PriceBreakdown
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTextField
import com.rently.app.core.designsystem.SecondaryButton
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.ui.Load
import com.rently.app.core.util.Money
import com.rently.app.feature.common.PhotoPickerSection

@Composable
private fun FormColumn(content: @Composable () -> Unit) {
    ContentWidth {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            content()
            Spacer(Modifier.height(24.dp))
        }
    }
}

// ---------- Checkout ----------

@Composable
fun CheckoutScreen(onBack: () -> Unit, onDone: () -> Unit, vm: CheckoutViewModel = hiltViewModel()) {
    val detail by vm.detail.collectAsStateWithLifecycle()
    val order by vm.order.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onDone() }

    RentlyScaffold(topBar = { BackTopBar("Payment", onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = detail) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, { vm.load() }, offline = s.offline)
                is Load.Ready -> FormColumn {
                    val d = s.data
                    Text(d.product.name.orEmpty(), style = MaterialTheme.typography.titleLarge)
                    RentlyCard {
                        PriceBreakdown(d.booking.lines, "Total to pay", d.booking.totalAmountPaise)
                        Spacer(Modifier.height(8.dp))
                        Text(
                            "The refundable deposit is held and returned after the item comes back in the same condition.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    val o = order
                    when {
                        o == null -> PrimaryButton("Continue to payment", vm::start, Modifier.fillMaxWidth().testTag("start_payment"), loading = busy)
                        o.sandbox -> {
                            NoteCard(
                                "Sandbox checkout",
                                "This is a test payment. No real money moves. Choose an outcome to simulate the payment gateway.",
                                tone = NoteTone.Warning,
                                modifier = Modifier.testTag("sandbox_note"),
                            )
                            KeyValue("Order", o.orderId)
                            KeyValue("Amount", Money.format(o.amountPaise))
                            PrimaryButton("Simulate successful payment", { vm.pay(true) }, Modifier.fillMaxWidth().testTag("sandbox_success"), loading = busy)
                            SecondaryButton("Simulate failed payment", { vm.pay(false) }, Modifier.fillMaxWidth(), enabled = !busy, destructive = true)
                        }
                        else -> NoteCard(
                            "Payment app required",
                            "This server uses ${o.provider}. Native ${o.provider} checkout is not included in this build. " +
                                "Complete the payment on the Rently website; the booking updates here automatically.",
                            tone = NoteTone.Info,
                        )
                    }
                    Text(
                        "Payments are confirmed only by the server after the payment provider verifies them.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

// ---------- Condition ----------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ConditionScreen(onBack: () -> Unit, onDone: () -> Unit, vm: ConditionViewModel = hiltViewModel()) {
    val detail by vm.detail.collectAsStateWithLifecycle()
    val form by vm.form.collectAsStateWithLifecycle()
    val photos by vm.photos.items.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onDone() }
    val handover = vm.stage == "handover"

    RentlyScaffold(topBar = { BackTopBar(if (handover) "Handover condition" else "Return condition", onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = detail) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, onBack, offline = s.offline)
                is Load.Ready -> FormColumn {
                    val d = s.data
                    NoteCard(
                        null,
                        if (handover) "Photograph the item from every side before it changes hands. Both of you record the condition; these photos protect you if there is a dispute."
                        else "Photograph the item as it is returned, from the same angles as the handover photos.",
                    )
                    SectionTitle("Photos")
                    PhotoPickerSection(photos, vm.photos::add, vm.photos::remove, vm.photos::retry)

                    val handoverPhotos = d.records.filter { it.stage == "handover" }.flatMap { it.evidenceUrls }
                    if (!handover && handoverPhotos.isNotEmpty()) {
                        SectionTitle("Handover photos for comparison")
                        PhotoStrip(handoverPhotos)
                    }

                    SectionTitle("Checklist")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("The item matches the listing", modifier = Modifier.weight(1f))
                        Switch(checked = form.matches, onCheckedChange = { v -> vm.update { it.copy(matches = v) } })
                    }
                    if (d.product.accessories.isNotEmpty()) {
                        Text("Accessories present", style = MaterialTheme.typography.labelLarge)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            d.product.accessories.forEach { a ->
                                FilterChip(
                                    selected = a in form.accessories,
                                    onClick = { vm.update { f -> f.copy(accessories = if (a in f.accessories) f.accessories - a else f.accessories + a) } },
                                    label = { Text(a) },
                                )
                            }
                        }
                    }
                    d.product.existingDamage?.takeIf { it.isNotBlank() }?.let { KeyValue("Disclosed by the owner", it) }
                    RentlyTextField(form.visibleDamage, { v -> vm.update { it.copy(visibleDamage = v.take(1000)) } }, "Visible damage or wear", singleLine = false, minLines = 2)
                    RentlyTextField(form.identifying, { v -> vm.update { it.copy(identifying = v.take(300)) } }, "Serial number or identifying marks")
                    RentlyTextField(form.notes, { v -> vm.update { it.copy(notes = v.take(1000)) } }, "Notes", singleLine = false, minLines = 2)
                    PrimaryButton(
                        if (handover) "Submit handover" else "Submit return",
                        vm::submit,
                        Modifier.fillMaxWidth().testTag("submit_condition"),
                        loading = busy,
                        enabled = photos.none { it.uploading },
                    )
                }
            }
        }
    }
}

// ---------- Raise claim ----------

@Composable
fun ClaimScreen(onBack: () -> Unit, onDone: () -> Unit, vm: ClaimViewModel = hiltViewModel()) {
    val form by vm.form.collectAsStateWithLifecycle()
    val photos by vm.photos.items.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onDone() }

    RentlyScaffold(topBar = { BackTopBar("Raise a claim", onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            FormColumn {
                NoteCard(
                    null,
                    "Nothing is deducted from the deposit unless the renter agrees or Rently decides after reviewing both sides. Normal wear and tear and damage disclosed before the rental are never chargeable.",
                )
                SectionTitle("What happened?")
                Column {
                    CLAIM_TYPES.forEach { (key, label) ->
                        Row(
                            Modifier.fillMaxWidth().selectable(form.type == key, role = Role.RadioButton) { vm.update { it.copy(type = key) } },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = form.type == key, onClick = null)
                            Spacer(Modifier.width(8.dp))
                            Text(label, modifier = Modifier.padding(vertical = 10.dp))
                        }
                    }
                }
                RentlyTextField(form.description, { v -> vm.update { it.copy(description = v.take(3000)) } }, "Describe the problem", singleLine = false, minLines = 4)
                RentlyTextField(
                    form.amount, { v -> vm.update { it.copy(amount = v.filter { c -> c.isDigit() || c == '.' }.take(10)) } },
                    "Estimated repair or replacement cost", prefix = "₹ ",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                )
                SectionTitle("Evidence photos")
                PhotoPickerSection(photos, vm.photos::add, vm.photos::remove, vm.photos::retry)
                PrimaryButton("Submit claim", vm::submit, Modifier.fillMaxWidth(), loading = busy)
            }
        }
    }
}

// ---------- Respond to claim ----------

@Composable
fun ClaimRespondScreen(onBack: () -> Unit, onDone: () -> Unit, vm: ClaimRespondViewModel = hiltViewModel()) {
    val detail by vm.detail.collectAsStateWithLifecycle()
    val text by vm.text.collectAsStateWithLifecycle()
    val photos by vm.photos.items.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onDone() }

    RentlyScaffold(topBar = { BackTopBar("Respond to claim", onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = detail) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, { vm.load() }, offline = s.offline)
                is Load.Ready -> FormColumn {
                    val claim = s.data.claims.firstOrNull { it.id == vm.claimId }
                    if (claim == null) {
                        NoteCard(null, "This claim is no longer open.", tone = NoteTone.Warning)
                        return@FormColumn
                    }
                    RentlyCard {
                        Text(claim.typeLabel, style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(6.dp))
                        Text(claim.description, style = MaterialTheme.typography.bodyMedium)
                        KeyValue("Amount claimed", Money.format(claim.estimatedCostPaise))
                        if (claim.evidenceUrls.isNotEmpty()) PhotoStrip(claim.evidenceUrls, label = "Owner photo")
                    }
                    NoteCard(null, "Accepting deducts the claimed amount from your deposit. If you contest, Rently reviews the handover and return photos from both sides.")
                    RentlyTextField(text, vm::setText, "Your response", singleLine = false, minLines = 4)
                    SectionTitle("Your photos (optional)")
                    PhotoPickerSection(photos, vm.photos::add, vm.photos::remove, vm.photos::retry)
                    PrimaryButton("Contest the claim", { vm.respond(false) }, Modifier.fillMaxWidth(), loading = busy)
                    SecondaryButton("Accept and pay from deposit", { vm.respond(true) }, Modifier.fillMaxWidth(), enabled = !busy)
                }
            }
        }
    }
}

// ---------- Review ----------

@Composable
fun ReviewScreen(onBack: () -> Unit, onDone: () -> Unit, vm: ReviewViewModel = hiltViewModel()) {
    val detail by vm.detail.collectAsStateWithLifecycle()
    val ratings by vm.ratings.collectAsStateWithLifecycle()
    val text by vm.text.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onDone() }
    val title = when (vm.type) {
        "renter_to_owner" -> "Review the owner"
        "owner_to_renter" -> "Review the renter"
        else -> "Review the item"
    }

    RentlyScaffold(topBar = { BackTopBar(title, onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = detail) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, { vm.load() }, offline = s.offline)
                is Load.Ready -> FormColumn {
                    val criteria = s.data.reviewCriteria[vm.type].orEmpty()
                    if (criteria.isEmpty()) {
                        NoteCard(null, "This review is no longer available. You may have already submitted it.", tone = NoteTone.Warning)
                        return@FormColumn
                    }
                    Text(s.data.product.name.orEmpty(), style = MaterialTheme.typography.titleMedium)
                    criteria.forEach { c ->
                        Column {
                            Text(c.label, style = MaterialTheme.typography.labelLarge)
                            StarRow(ratings[c.key] ?: 0) { vm.rate(c.key, it) }
                        }
                    }
                    RentlyTextField(text, vm::setText, "Tell others about your experience (optional)", singleLine = false, minLines = 4)
                    Text("Reviews are public and can't be edited after submission.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    PrimaryButton("Submit review", vm::submit, Modifier.fillMaxWidth(), loading = busy)
                }
            }
        }
    }
}

@Composable
private fun StarRow(value: Int, onChange: (Int) -> Unit) {
    Row {
        (1..5).forEach { i ->
            IconButton(onClick = { onChange(i) }) {
                Icon(
                    if (i <= value) Icons.Filled.Star else Icons.Outlined.StarOutline,
                    contentDescription = "$i star${if (i == 1) "" else "s"}",
                    tint = if (i <= value) Color(0xFFE0A526) else MaterialTheme.colorScheme.outline,
                )
            }
        }
    }
}
