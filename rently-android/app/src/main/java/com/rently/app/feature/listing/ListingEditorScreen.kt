package com.rently.app.feature.listing

import androidx.compose.animation.animateContentSize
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ConfirmDialog
import com.rently.app.core.designsystem.ContentWidth
import com.rently.app.core.designsystem.DateField
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTextField
import com.rently.app.core.designsystem.RentlyTheme
import com.rently.app.core.designsystem.SecondaryButton
import com.rently.app.core.designsystem.categoryIcon
import com.rently.app.core.network.CategoryFieldDto
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.network.ListingDetailDto
import com.rently.app.core.network.ListingDraftDto
import com.rently.app.core.util.Dates
import com.rently.app.core.util.editText
import com.rently.app.domain.BookingStatus
import com.rently.app.feature.common.PhotoPickerSection
import com.rently.app.feature.product.conditionLabel
import java.time.LocalDate

@Composable
fun ListingEditorScreen(onBack: () -> Unit, onPreview: (String) -> Unit, vm: ListingEditorViewModel = hiltViewModel()) {
    val listing by vm.listing.collectAsStateWithLifecycle()
    val closed by vm.closed.collectAsStateWithLifecycle()
    var menu by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    CollectMessages(vm.messages)
    LaunchedEffect(closed) { if (closed) onBack() }

    val status = (listing as? com.rently.app.core.ui.Load.Ready)?.data?.product?.status
    RentlyScaffold(
        topBar = {
            BackTopBar(if (status == "draft") "New listing" else "Edit listing", onBack) {
                if (status == "published") TextButton(onClick = { onPreview(vm.id) }) { Text("View") }
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Outlined.MoreVert, contentDescription = "More options") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        if (status == "published") DropdownMenuItem(text = { Text("Pause listing") }, onClick = { menu = false; vm.setPaused(true) })
                        if (status == "paused") DropdownMenuItem(text = { Text("Resume listing") }, onClick = { menu = false; vm.setPaused(false) })
                        if (status == "draft" || status == "changes_requested") DropdownMenuItem(
                            text = { Text("Delete draft", color = MaterialTheme.colorScheme.error) },
                            leadingIcon = { Icon(Icons.Outlined.Delete, contentDescription = null) },
                            onClick = { menu = false; confirmDelete = true },
                        )
                    }
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = listing) {
                com.rently.app.core.ui.Load.Loading -> LoadingState()
                is com.rently.app.core.ui.Load.Failed -> ErrorState(s.message, vm::load, offline = s.offline)
                is com.rently.app.core.ui.Load.Ready -> EditorContent(s.data, vm)
            }
        }
    }
    if (confirmDelete) ConfirmDialog("Delete this draft?", "Photos and details will be removed. This can't be undone.", "Delete", vm::delete, { confirmDelete = false }, destructive = true)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EditorContent(l: ListingDetailDto, vm: ListingEditorViewModel) {
    val forms by vm.forms.collectAsStateWithLifecycle()
    val working by vm.working.collectAsStateWithLifecycle()
    val config by vm.config.collectAsStateWithLifecycle()
    val suggestion by vm.suggestion.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val photoQueue by vm.photos.items.collectAsStateWithLifecycle()
    val spinQueue by vm.spinFrames.items.collectAsStateWithLifecycle()
    val videoQueue by vm.videos.items.collectAsStateWithLifecycle()
    val p = l.product

    ContentWidth(maxWidth = 760.dp) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(16.dp).testTag("listing_editor"),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            StatusHeader(l)

            // Photos
            EditorSection("1. Photos", done = l.media.any { it.sourceType == "original_photo" }, initiallyOpen = l.media.isEmpty()) {
                Text("Add clear photos of the real item from several angles. Stock images are not allowed.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                val photos = l.media.filter { it.sourceType == "original_photo" }
                if (photos.isNotEmpty()) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        photos.forEach { m -> RemovableThumb(m.mediaUrl) { vm.removeMedia(m.id) } }
                    }
                }
                PhotoPickerSection(photoQueue.filter { it.path == null }, vm.photos::add, vm.photos::remove, vm.photos::retry, max = 30)

                HorizontalDivider()
                Text("360° view (optional)", style = MaterialTheme.typography.titleSmall)
                val frames = l.media.filter { it.mediaType == "spin360_frame" }
                Text(
                    "Walk around the item and take 12 to 36 photos at even steps. Buyers drag to rotate. ${frames.size} frames uploaded.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                PhotoPickerSection(spinQueue.filter { it.path == null }, vm.spinFrames::add, vm.spinFrames::remove, vm.spinFrames::retry, max = 36)

                HorizontalDivider()
                Text("Your own video (optional)", style = MaterialTheme.typography.titleSmall)
                val ownVideos = l.media.filter { it.sourceType == "owner_video" }
                ownVideos.forEach { m ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Video ${m.displayOrder + 1}", modifier = Modifier.weight(1f))
                        IconButton(onClick = { vm.removeMedia(m.id) }) { Icon(Icons.Outlined.Delete, contentDescription = "Remove video") }
                    }
                }
                PhotoPickerSection(
                    videoQueue.filter { it.path == null }, onAdd = {}, onRemove = vm.videos::remove, onRetry = vm.videos::retry, max = 3,
                    allowVideo = true, onAddVideo = { vm.videos.add(listOf(it)) }, allowPhotos = false,
                )
            }

            // Category
            EditorSection("2. Category", done = l.category != null, initiallyOpen = l.category == null) {
                CategoryPicker(config, l.category?.id, working == "category", vm::setCategory)
            }

            if (l.category != null) {
                // AI assist
                AiCard(config, working, suggestion, vm)

                EditorSection("3. Details", done = l.issues.none { it.step in 3..5 } && !p.name.isNullOrBlank()) {
                    val d = forms.details
                    RentlyTextField(d.name, { v -> vm.edit { it.copy(details = it.details.copy(name = v.take(140))) } }, "Item name")
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        RentlyTextField(d.brand, { v -> vm.edit { it.copy(details = it.details.copy(brand = v.take(80))) } }, "Brand", Modifier.weight(1f))
                        RentlyTextField(d.model, { v -> vm.edit { it.copy(details = it.details.copy(model = v.take(80))) } }, "Model", Modifier.weight(1f))
                    }
                    l.fields.filter { it.key !in setOf("brand", "model") }.groupBy { it.group }.forEach { (group, fields) ->
                        Text(group, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        fields.forEach { f ->
                            AttributeField(f, d.attributes[f.key].orEmpty()) { v ->
                                vm.edit { it.copy(details = it.details.copy(attributes = it.details.attributes + (f.key to v))) }
                            }
                        }
                    }
                    RentlyTextField(d.accessories, { v -> vm.edit { it.copy(details = it.details.copy(accessories = v.take(800))) } }, "Included accessories (comma separated)")
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        RentlyTextField(
                            d.ageMonths, { v -> vm.edit { it.copy(details = it.details.copy(ageMonths = v.filter(Char::isDigit).take(3))) } },
                            "Age (months)", Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        )
                        RentlyTextField(
                            d.estimatedValue, { v -> vm.edit { it.copy(details = it.details.copy(estimatedValue = money(v))) } },
                            "Current value", Modifier.weight(1f), prefix = "₹ ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        )
                    }
                    RentlyTextField(
                        d.originalValue, { v -> vm.edit { it.copy(details = it.details.copy(originalValue = money(v))) } },
                        "Original price (optional)", prefix = "₹ ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    )
                    SaveButton("details", working, vm::saveDetails)
                }

                EditorSection("4. Condition", done = p.condition != null && l.issues.none { it.step == 6 }) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("new", "like_new", "good", "fair", "worn").forEach { c ->
                            FilterChip(selected = forms.condition == c, onClick = { vm.edit { it.copy(condition = c) } }, label = { Text(conditionLabel(c)) })
                        }
                    }
                    RentlyTextField(
                        forms.existingDamage, { v -> vm.edit { it.copy(existingDamage = v.take(1000)) } },
                        "Known scratches, wear or defects", singleLine = false, minLines = 3,
                        supporting = "Disclosed wear can never be claimed against a renter.",
                    )
                    SaveButton("condition", working, vm::saveCondition)
                }

                EditorSection("5. Pricing", done = p.rentalPricePaise != null && l.issues.none { it.step == 7 }) {
                    val units = l.category.pricingUnits
                    val f = forms.pricing
                    units.forEach { unit ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = f.primaryUnit == unit, onClick = { vm.edit { it.copy(pricing = it.pricing.copy(primaryUnit = unit)) } })
                            RentlyTextField(
                                f.prices[unit].orEmpty(),
                                { v -> vm.edit { it.copy(pricing = it.pricing.copy(prices = it.pricing.prices + (unit to money(v)))) } },
                                "Price per $unit", Modifier.weight(1f), prefix = "₹ ",
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            )
                        }
                    }
                    Text("The selected unit is shown as the headline price.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        RentlyTextField(f.minHours, { v -> vm.edit { it.copy(pricing = it.pricing.copy(minHours = v.filter(Char::isDigit).take(4))) } }, "Min hours", Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                        RentlyTextField(f.maxHours, { v -> vm.edit { it.copy(pricing = it.pricing.copy(maxHours = v.filter(Char::isDigit).take(4))) } }, "Max hours", Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                    }
                    RentlyTextField(f.lateFee, { v -> vm.edit { it.copy(pricing = it.pricing.copy(lateFee = money(v))) } }, "Late fee per day", prefix = "₹ ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                    SaveButton("pricing", working, vm::savePricing)
                }

                EditorSection("6. Deposit", done = p.securityDepositPaise != null && l.issues.none { it.step == 9 }) {
                    val f = forms.deposit
                    RentlyTextField(f.deposit, { v -> vm.edit { it.copy(deposit = it.deposit.copy(deposit = money(v))) } }, "Refundable security deposit", prefix = "₹ ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                    if (l.category.cleaningSupported) {
                        RentlyTextField(f.cleaningFee, { v -> vm.edit { it.copy(deposit = it.deposit.copy(cleaningFee = money(v))) } }, "Cleaning fee", prefix = "₹ ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                        Text("Who cleans after the rental?", style = MaterialTheme.typography.labelLarge)
                        listOf("owner" to "I clean it", "renter" to "Renter returns it clean", "platform_partner" to "Rently cleaning partner").forEach { (key, label) ->
                            RadioRow(label, f.cleaningResponsibility == key) { vm.edit { it.copy(deposit = it.deposit.copy(cleaningResponsibility = key)) } }
                        }
                    }
                    SaveButton("deposit", working, vm::saveDeposit)
                }

                EditorSection("7. Pickup and handover", done = p.locationId != null && l.issues.none { it.step == 10 }) {
                    PickupEditor(l, forms, config, vm)
                    SaveButton("pickup", working, vm::savePickup)
                }

                EditorSection("8. Description", done = !p.description.isNullOrBlank()) {
                    OutlinedButton(onClick = vm::generateDescription, enabled = working == null) {
                        if (working == "describe") CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        else Icon(Icons.Outlined.AutoAwesome, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("Write a draft with AI")
                    }
                    RentlyTextField(forms.description, { v -> vm.edit { it.copy(description = v.take(4000)) } }, "Description", singleLine = false, minLines = 5)
                    SaveButton("description", working, vm::saveDescription)
                }

                EditorSection("9. Availability", done = true) { AvailabilityEditor(l, busy, vm) }

                EditorSection("10. Showcase video", done = l.renderJobs.any { it.status == "succeeded" }) { RenderEditor(l, config, busy, vm) }

                SubmitCard(l, busy, vm)
            }
            Spacer(Modifier.height(32.dp))
        }
    }
}

private fun money(v: String) = v.filter { it.isDigit() || it == '.' }.take(10)

@Composable
private fun StatusHeader(l: ListingDetailDto) {
    val status = l.product.status ?: "draft"
    val (label, tone) = when (status) {
        "published" -> "Live" to NoteTone.Success
        "pending_review" -> "Waiting for review" to NoteTone.Info
        "changes_requested" -> "Changes requested" to NoteTone.Warning
        "paused" -> "Paused" to NoteTone.Warning
        "rejected" -> "Not approved" to NoteTone.Danger
        else -> "Draft" to NoteTone.Info
    }
    NoteCard(label, l.product.moderationNote ?: when (status) {
        "draft" -> "Complete each section, then submit. Your progress is saved section by section."
        "pending_review" -> "Our team checks new listings for safety and accuracy, usually within a day."
        "published" -> "Renters near you can find and request this item."
        else -> "Update the listing and submit again."
    }, tone = tone)
}

@Composable
private fun EditorSection(title: String, done: Boolean, initiallyOpen: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    var open by rememberSaveable(title) { mutableStateOf(initiallyOpen) }
    RentlyCard(Modifier.animateContentSize()) {
        Row(
            Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).clickable(role = Role.Button) { open = !open }.padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                if (done) Icons.Outlined.CheckCircle else Icons.Outlined.ErrorOutline,
                contentDescription = if (done) "Complete" else "Needs attention",
                tint = if (done) RentlyTheme.extended.success else MaterialTheme.colorScheme.outline,
            )
            Spacer(Modifier.width(10.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            Icon(if (open) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = if (open) "Collapse" else "Expand")
        }
        if (open) {
            Spacer(Modifier.height(12.dp))
            Column(verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
        }
    }
}

@Composable
private fun SaveButton(section: String, working: String?, onSave: () -> Unit) {
    PrimaryButton("Save", onSave, Modifier.fillMaxWidth(), loading = working == section, enabled = working == null)
}

@Composable
private fun RadioRow(label: String, selected: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().selectable(selected, role = Role.RadioButton, onClick = onClick), verticalAlignment = Alignment.CenterVertically) {
        RadioButton(selected = selected, onClick = null)
        Spacer(Modifier.width(8.dp))
        Text(label, modifier = Modifier.padding(vertical = 8.dp))
    }
}

@Composable
private fun RemovableThumb(url: String, onRemove: () -> Unit) {
    Box(Modifier.size(92.dp)) {
        NetImage(url, null, Modifier.fillMaxSize().clip(MaterialTheme.shapes.medium))
        Surface(
            shape = CircleShape,
            color = Color.Black.copy(alpha = 0.6f),
            modifier = Modifier.align(Alignment.TopEnd).padding(4.dp).size(26.dp).clickable(onClick = onRemove),
        ) { Icon(Icons.Filled.Close, contentDescription = "Remove photo", tint = Color.White, modifier = Modifier.padding(4.dp)) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CategoryPicker(config: ConfigDto?, selectedId: String?, saving: Boolean, onSelect: (String) -> Unit) {
    val categories = config?.categories.orEmpty()
    if (categories.isEmpty()) {
        Text("Loading categories…")
        return
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        categories.forEach { c ->
            FilterChip(
                selected = c.id == selectedId,
                enabled = c.isActive && !saving,
                onClick = { onSelect(c.id) },
                leadingIcon = { Icon(categoryIcon(c.icon, c.slug), contentDescription = null, modifier = Modifier.size(18.dp)) },
                label = { Text(if (c.isActive) c.name else "${c.name} (coming soon)") },
            )
        }
    }
    categories.firstOrNull { it.id == selectedId }?.regulatoryNotes?.let { NoteCard("Rules for this category", it, tone = NoteTone.Warning) }
}

@Composable
private fun AttributeField(f: CategoryFieldDto, value: String, onChange: (String) -> Unit) {
    val label = f.label + (f.unit?.let { " ($it)" } ?: "") + if (f.required) " *" else ""
    when (f.type) {
        "select" -> Dropdown(label, value, f.options, onChange)
        "boolean" -> Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(label, modifier = Modifier.weight(1f))
            Switch(checked = value.equals("true", true) || value.equals("yes", true), onCheckedChange = { onChange(if (it) "true" else "false") })
        }
        "multiselect" -> {
            val selected = value.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toSet()
            Text(label, style = MaterialTheme.typography.labelLarge)
            @OptIn(ExperimentalLayoutApi::class)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                f.options.forEach { o ->
                    FilterChip(
                        selected = o in selected,
                        onClick = { onChange((if (o in selected) selected - o else selected + o).joinToString(", ")) },
                        label = { Text(o) },
                    )
                }
            }
        }
        "number" -> RentlyTextField(value, { onChange(it.filter { c -> c.isDigit() || c == '.' }.take(12)) }, label, supporting = f.question, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
        "textarea" -> RentlyTextField(value, { onChange(it.take(2000)) }, label, supporting = f.question, singleLine = false, minLines = 2)
        "date" -> RentlyTextField(value, { onChange(it.take(10)) }, "$label (YYYY-MM-DD)", supporting = f.question)
        else -> RentlyTextField(value, { onChange(it.take(200)) }, label, supporting = f.question)
    }
}

@Composable
private fun Dropdown(label: String, value: String, options: List<String>, onChange: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = value,
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { Icon(if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = null) },
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable),
        )
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }, modifier = Modifier.exposedDropdownSize()) {
            options.forEach { o -> DropdownMenuItem(text = { Text(o) }, onClick = { onChange(o); expanded = false }) }
        }
    }
}

@Composable
private fun AiCard(config: ConfigDto?, working: String?, suggestion: ListingDraftDto?, vm: ListingEditorViewModel) {
    RentlyCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text("Fill in details from your photos", style = MaterialTheme.typography.titleSmall)
                Text(
                    if (config?.ai?.configured == true) "AI suggests the brand, model and visible details. You confirm everything."
                    else "Demo mode: suggestions come from a sample provider, not a real AI model.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        if (suggestion == null) {
            OutlinedButton(onClick = vm::analyze, enabled = working == null) {
                if (working == "analyze") CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(6.dp))
                Text(if (working == "analyze") "Analysing photos…" else "Analyse photos")
            }
            if (working == "analyze") LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp))
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                suggestion.productName?.let { Text("Name: $it", style = MaterialTheme.typography.bodyMedium) }
                listOfNotNull(suggestion.brand, suggestion.model).takeIf { it.isNotEmpty() }?.let { Text("Brand / model: ${it.joinToString(" ")} (${suggestion.brandConfidence} confidence)", style = MaterialTheme.typography.bodyMedium) }
                suggestion.conditionSuggestion?.let { Text("Condition: ${conditionLabel(it)}", style = MaterialTheme.typography.bodyMedium) }
                suggestion.attributes.filterValues { it.value.editText().isNotBlank() }.forEach { (k, v) ->
                    Text("$k: ${v.value.editText()} (${v.confidence})", style = MaterialTheme.typography.bodySmall)
                }
                if (suggestion.visibleDefects.isNotEmpty()) Text("Visible defects: ${suggestion.visibleDefects.joinToString("; ")}", style = MaterialTheme.typography.bodySmall)
                suggestion.questions.forEach { q -> Text("• ${q.question}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                if (suggestion.isMock) Text("Sample suggestions (AI provider not configured).", style = MaterialTheme.typography.labelSmall, color = RentlyTheme.extended.warning)
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PrimaryButton("Use suggestions", vm::applySuggestion)
                TextButton(onClick = vm::dismissSuggestion) { Text("Dismiss") }
            }
        }
    }
}

@Composable
private fun PickupEditor(l: ListingDetailDto, forms: EditorForms, config: ConfigDto?, vm: ListingEditorViewModel) {
    val f = forms.pickup
    Text("Pickup address", style = MaterialTheme.typography.labelLarge)
    Text("Renters only see the neighbourhood until a booking is paid.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    l.addresses.forEach { a ->
        RadioRow("${a.label}: ${a.addressLine}, ${a.pincode}", !f.useNewAddress && f.addressId == a.id) {
            vm.edit { it.copy(pickup = it.pickup.copy(addressId = a.id, useNewAddress = false)) }
        }
    }
    RadioRow("Add a new address", f.useNewAddress || l.addresses.isEmpty()) { vm.edit { it.copy(pickup = it.pickup.copy(useNewAddress = true)) } }
    if (f.useNewAddress || l.addresses.isEmpty()) {
        val a = f.newAddress
        fun upd(change: (com.rently.app.domain.NewAddressForm) -> com.rently.app.domain.NewAddressForm) =
            vm.edit { it.copy(pickup = it.pickup.copy(newAddress = change(it.pickup.newAddress))) }
        RentlyTextField(a.label, { v -> upd { it.copy(label = v.take(40)) } }, "Label (e.g. Home)")
        RentlyTextField(a.addressLine, { v -> upd { it.copy(addressLine = v.take(300)) } }, "Street address")
        RentlyTextField(a.landmark, { v -> upd { it.copy(landmark = v.take(120)) } }, "Landmark (optional)")
        val localities = config?.localities?.filter { it.isEnabled }.orEmpty()
        Dropdown("Neighbourhood", localities.firstOrNull { it.id == a.localityId }?.name.orEmpty(), localities.map { it.name }) { name ->
            upd { it.copy(localityId = localities.firstOrNull { l -> l.name == name }?.id) }
        }
        RentlyTextField(a.pincode, { v -> upd { it.copy(pincode = v.filter(Char::isDigit).take(6)) } }, "PIN code", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
    }
    HorizontalDivider()
    Text("Handover options", style = MaterialTheme.typography.labelLarge)
    listOf("renter_pickup", "owner_delivery").forEach { key ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = key in f.fulfilment, onCheckedChange = { checked ->
                vm.edit { it.copy(pickup = it.pickup.copy(fulfilment = if (checked) it.pickup.fulfilment + key else it.pickup.fulfilment - key)) }
            })
            Text(BookingStatus.fulfilmentLabel(key))
        }
    }
    if ("owner_delivery" in f.fulfilment) {
        RentlyTextField(f.deliveryFee, { v -> vm.edit { it.copy(pickup = it.pickup.copy(deliveryFee = money(v))) } }, "Delivery fee", prefix = "₹ ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
    }
    HorizontalDivider()
    Text("Cancellation policy", style = MaterialTheme.typography.labelLarge)
    listOf("flexible", "moderate", "strict").forEach { key ->
        Column {
            RadioRow(key.replaceFirstChar { it.uppercase() }, f.cancellationPolicy == key) { vm.edit { it.copy(pickup = it.pickup.copy(cancellationPolicy = key)) } }
            config?.cancellationPolicies?.get(key)?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(start = 40.dp))
            }
        }
    }
}

@Composable
private fun AvailabilityEditor(l: ListingDetailDto, busy: Boolean, vm: ListingEditorViewModel) {
    var start by remember { mutableStateOf<LocalDate?>(null) }
    var end by remember { mutableStateOf<LocalDate?>(null) }
    var maintenance by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    Text("Block dates when the item isn't available. Booked dates are blocked automatically.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    l.blocks.forEach { b ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("${Dates.date(b.startAt)} → ${Dates.date(b.endAt)}", style = MaterialTheme.typography.bodyMedium)
                Text(listOfNotNull(b.availabilityStatus.replaceFirstChar { it.uppercase() }, b.note).joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            IconButton(onClick = { vm.removeBlock(b.id) }) { Icon(Icons.Outlined.Delete, contentDescription = "Remove blocked dates") }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        DateField("From", start, { start = it; if (end == null || end!!.isBefore(it)) end = it }, Modifier.weight(1f))
        DateField("To", end, { end = it }, Modifier.weight(1f), minDate = start ?: LocalDate.now(Dates.IST))
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked = maintenance, onCheckedChange = { maintenance = it })
        Text("Maintenance")
    }
    RentlyTextField(note, { note = it.take(200) }, "Note (optional)")
    SecondaryButton("Block these dates", {
        val s = start
        val e = end
        if (s != null && e != null) {
            vm.addBlock(s, e, if (maintenance) "maintenance" else "blocked", note)
            start = null; end = null; note = ""
        }
    }, Modifier.fillMaxWidth(), enabled = start != null && end != null && !busy)
}

@Composable
private fun RenderEditor(l: ListingDetailDto, config: ConfigDto?, busy: Boolean, vm: ListingEditorViewModel) {
    Text(
        "Create a short video from your photos and details. Videos are rendered on the Rently server.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    if (!l.showcaseReady) {
        NoteCard(null, "Add photos and save the details first.", tone = NoteTone.Info)
        return
    }
    l.renderJobs.forEach { j ->
        Column(Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(config?.videoTemplates?.firstOrNull { it.id == j.templateId }?.label ?: j.templateId, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                Text(j.status.replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.labelMedium)
                if (j.status == "failed") TextButton(onClick = { vm.retryRender(j.id) }) { Text("Retry") }
            }
            if (j.status == "rendering" || j.status == "queued") {
                val progress = ((j.progress ?: 0.0).let { if (it > 1) it / 100 else it }).toFloat().coerceIn(0f, 1f)
                if (j.status == "queued") LinearProgressIndicator(Modifier.fillMaxWidth()) else LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
            }
            j.error?.let { Text(it, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error) }
        }
    }
    config?.videoTemplates?.forEach { t ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(t.label, style = MaterialTheme.typography.bodyMedium)
                Text(t.description, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            TextButton(onClick = { vm.render(t.id) }, enabled = !busy) { Text("Create") }
        }
    }
}

@Composable
private fun SubmitCard(l: ListingDetailDto, busy: Boolean, vm: ListingEditorViewModel) {
    val status = l.product.status ?: "draft"
    if (status !in setOf("draft", "changes_requested", "rejected")) return
    RentlyCard {
        Text("Ready to publish?", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        if (l.issues.isEmpty()) {
            Text("Everything required is filled in.", style = MaterialTheme.typography.bodyMedium, color = RentlyTheme.extended.success)
        } else {
            l.issues.forEach { Text("• ${it.message}", style = MaterialTheme.typography.bodyMedium) }
        }
        Spacer(Modifier.height(12.dp))
        PrimaryButton("Submit listing", vm::submit, Modifier.fillMaxWidth().testTag("submit_listing"), loading = busy, enabled = l.issues.isEmpty())
    }
}
