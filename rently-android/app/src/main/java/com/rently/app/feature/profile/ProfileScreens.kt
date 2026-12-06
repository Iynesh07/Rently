package com.rently.app.feature.profile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Business
import androidx.compose.material.icons.outlined.DeleteForever
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Gavel
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.rently.app.core.designsystem.ListRow
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.datastore.ThemeMode
import com.rently.app.core.designsystem.Avatar
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ConfirmDialog
import com.rently.app.core.designsystem.ContentWidth
import com.rently.app.core.designsystem.EmptyState
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.KeyValue
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.ProductCard
import com.rently.app.core.designsystem.RatingText
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTextField
import com.rently.app.core.designsystem.RentlyTheme
import com.rently.app.core.designsystem.SecondaryButton
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.designsystem.VerifiedBadge
import com.rently.app.core.network.MeDto
import com.rently.app.core.ui.Load
import com.rently.app.core.util.Dates
import com.rently.app.core.util.Money
import com.rently.app.feature.common.ReportDialog
import com.rently.app.feature.product.ReviewItem

// ---------- Profile (account tab) ----------

data class ProfileNav(
    val onEdit: () -> Unit,
    val onVerification: () -> Unit,
    val onBusiness: () -> Unit,
    val onSaved: () -> Unit,
    val onNotifications: () -> Unit,
    val onSettings: () -> Unit,
    val onPublicProfile: (String) -> Unit,
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(nav: ProfileNav, vm: ProfileViewModel = hiltViewModel()) {
    val me by vm.me.collectAsStateWithLifecycle()
    val error by vm.error.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val uri = LocalUriHandler.current
    var confirmDelete by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }
    CollectMessages(vm.messages)
    LifecycleResumeEffect(Unit) {
        vm.refresh()
        onPauseOrDispose { }
    }
    val avatarPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { it?.let(vm::uploadAvatar) }

    RentlyScaffold(topBar = { TopAppBar(title = { Text("Account") }) }) { padding ->
        val m = me
        when {
            m == null && error != null -> ErrorState(error!!, vm::refresh, Modifier.padding(padding))
            m == null -> LoadingState(Modifier.padding(padding))
            else -> ContentWidth(modifier = Modifier.padding(padding)) {
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box {
                            Avatar(m.fullName, m.avatarUrl, 72.dp)
                            SmallFloatingActionButton(
                                onClick = { avatarPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                                modifier = Modifier.align(Alignment.BottomEnd).size(30.dp),
                            ) {
                                if (busy) CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp)
                                else Icon(Icons.Outlined.PhotoCamera, contentDescription = "Change photo", modifier = Modifier.size(16.dp))
                            }
                        }
                        Spacer(Modifier.width(16.dp))
                        Column(Modifier.weight(1f)) {
                            Text(m.fullName ?: "Rently member", style = MaterialTheme.typography.titleLarge)
                            Text(m.email.orEmpty(), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            TextButton(onClick = { nav.onPublicProfile(m.id) }, contentPadding = PaddingValues(0.dp)) { Text("View public profile") }
                        }
                    }
                    if (m.accountStatus != "active") NoteCard("Account restricted", "Your account is ${m.accountStatus}. Contact support to appeal.", tone = NoteTone.Danger)
                    if (m.deletionRequested) NoteCard(null, "Account deletion requested. Our team will confirm by email.", tone = NoteTone.Warning)

                    RentlyCard(onClick = nav.onVerification) {
                        Text("Trust and verification", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            VerifiedBadge("Email", m.emailVerified)
                            VerifiedBadge("Phone", m.phoneVerified)
                            VerifiedBadge("ID", m.identityStatus == "verified")
                        }
                        if (!m.phoneVerified) {
                            Spacer(Modifier.height(8.dp))
                            Text("Verify your phone to request and list items.", style = MaterialTheme.typography.bodySmall, color = RentlyTheme.extended.warning)
                        }
                    }

                    Reputation(m)

                    Column {
                        MenuRow(Icons.Outlined.Notifications, "Notifications", if (m.unreadNotifications > 0) "${m.unreadNotifications} unread" else null, onClick = nav.onNotifications)
                        MenuRow(Icons.Outlined.FavoriteBorder, "Saved and recently viewed", null, onClick = nav.onSaved)
                        MenuRow(Icons.Outlined.Edit, "Edit profile", null, onClick = nav.onEdit)
                        MenuRow(Icons.Outlined.VerifiedUser, "Verification", null, onClick = nav.onVerification)
                        MenuRow(Icons.Outlined.Business, "Business account", m.business?.let { "${it.name} · ${it.verificationStatus ?: "pending"}" }, onClick = nav.onBusiness)
                        MenuRow(Icons.Outlined.Settings, "Settings", null, onClick = nav.onSettings)
                        HorizontalDivider(Modifier.padding(vertical = 8.dp))
                        MenuRow(Icons.AutoMirrored.Outlined.HelpOutline, "Help and safety", null) { uri.openUri(vm.webUrl("help")) }
                        MenuRow(Icons.Outlined.Gavel, "Terms of service", null) { uri.openUri(vm.webUrl("terms")) }
                        MenuRow(Icons.Outlined.PrivacyTip, "Privacy policy", null) { uri.openUri(vm.webUrl("privacy")) }
                        HorizontalDivider(Modifier.padding(vertical = 8.dp))
                        MenuRow(Icons.AutoMirrored.Outlined.Logout, "Sign out", null) { confirmLogout = true }
                        if (!m.deletionRequested) MenuRow(Icons.Outlined.DeleteForever, "Delete my account", null, destructive = true) { confirmDelete = true }
                    }
                }
            }
        }
    }
    if (confirmDelete) ConfirmDialog(
        "Delete your account?",
        "We'll close your account after any open rentals and deposits are settled. Some records are kept as required by law.",
        "Request deletion", vm::requestDeletion, { confirmDelete = false }, destructive = true,
    )
    if (confirmLogout) ConfirmDialog("Sign out?", "You can sign in again any time.", "Sign out", vm::logout, { confirmLogout = false })
}

@Composable
private fun Reputation(m: MeDto) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        RentlyCard(Modifier.weight(1f)) {
            Text("As a renter", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            RatingText(m.renterReputation?.avgRating, m.renterReputation?.reviewCount ?: 0)
            Text("${m.renterReputation?.completedRentals ?: 0} rentals", style = MaterialTheme.typography.bodySmall)
        }
        RentlyCard(Modifier.weight(1f)) {
            Text("As an owner", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            RatingText(m.ownerReputation?.avgRating, m.ownerReputation?.reviewCount ?: 0)
            Text("${m.ownerReputation?.completedRentals ?: 0} rentals", style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun MenuRow(icon: ImageVector, title: String, subtitle: String?, destructive: Boolean = false, onClick: () -> Unit) {
    ListRow(
        headline = { Text(title, color = if (destructive) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface) },
        supporting = subtitle?.let { { Text(it) } },
        leading = { Icon(icon, contentDescription = null, tint = if (destructive) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant) },
        trailing = { Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null) },
        modifier = Modifier.clip(MaterialTheme.shapes.medium).clickable(role = Role.Button, onClick = onClick),
    )
}

// ---------- Edit profile ----------

@Composable
fun EditProfileScreen(onBack: () -> Unit, vm: EditProfileViewModel = hiltViewModel()) {
    val name by vm.name.collectAsStateWithLifecycle()
    val bio by vm.bio.collectAsStateWithLifecycle()
    val locality by vm.locality.collectAsStateWithLifecycle()
    val config by vm.config.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onBack() }
    RentlyScaffold(topBar = { BackTopBar("Edit profile", onBack) }) { padding ->
        ContentWidth(modifier = Modifier.padding(padding)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                RentlyTextField(name, vm::setName, "Full name")
                RentlyTextField(bio, vm::setBio, "About you (optional)", singleLine = false, minLines = 3, supporting = "Shown on your public profile.")
                SectionTitle("Home neighbourhood")
                config?.localities?.forEach { l ->
                    Row(Modifier.fillMaxWidth().selectable(locality == l.id, role = Role.RadioButton) { vm.setLocality(l.id) }, verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = locality == l.id, onClick = null)
                        Spacer(Modifier.width(8.dp))
                        Text(l.name + if (!l.isEnabled) " (coming soon)" else "", modifier = Modifier.padding(vertical = 10.dp))
                    }
                }
                PrimaryButton("Save", vm::save, Modifier.fillMaxWidth(), loading = busy)
            }
        }
    }
}

// ---------- Verification ----------

@Composable
fun VerificationScreen(onBack: () -> Unit, vm: VerificationViewModel = hiltViewModel()) {
    val me by vm.me.collectAsStateWithLifecycle()
    val phone by vm.phone.collectAsStateWithLifecycle()
    val code by vm.code.collectAsStateWithLifecycle()
    val sent by vm.codeSent.collectAsStateWithLifecycle()
    val sandbox by vm.sandboxCode.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    RentlyScaffold(topBar = { BackTopBar("Verification", onBack) }) { padding ->
        ContentWidth(modifier = Modifier.padding(padding)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                RentlyCard {
                    Text("Email", style = MaterialTheme.typography.titleSmall)
                    VerifiedBadge("Email", me?.emailVerified == true)
                }
                RentlyCard {
                    Text("Mobile number", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    if (me?.phoneVerified == true && !sent) {
                        VerifiedBadge("Phone", true)
                        Text(me?.phone.orEmpty(), style = MaterialTheme.typography.bodyMedium)
                        TextButton(onClick = { vm.setPhone(""); vm.sendCode() }) { Text("Change number") }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            RentlyTextField(phone, vm::setPhone, "Mobile number", prefix = "+91 ", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
                            if (sent) {
                                sandbox?.let { NoteCard("Test mode", "No SMS provider is configured on this server. Your code is $it.", tone = NoteTone.Warning) }
                                RentlyTextField(code, vm::setCode, "6-digit code", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword))
                                PrimaryButton("Verify", vm::verify, Modifier.fillMaxWidth(), loading = busy)
                                TextButton(onClick = vm::sendCode, enabled = !busy) { Text("Resend code") }
                            } else {
                                PrimaryButton("Send code", vm::sendCode, Modifier.fillMaxWidth(), loading = busy)
                            }
                        }
                    }
                }
                RentlyCard {
                    Text("Government ID", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    when (me?.identityStatus) {
                        "verified" -> VerifiedBadge("ID", true)
                        "pending" -> Text("Your verification request is being processed.", style = MaterialTheme.typography.bodyMedium)
                        else -> {
                            Text(
                                "ID verification unlocks higher-value rentals. Rently never shows your ID to other members.",
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            Spacer(Modifier.height(8.dp))
                            SecondaryButton("Request ID verification", vm::requestIdentity, Modifier.fillMaxWidth(), enabled = !busy)
                        }
                    }
                }
            }
        }
    }
}

// ---------- Business ----------

@Composable
fun BusinessScreen(onBack: () -> Unit, vm: BusinessViewModel = hiltViewModel()) {
    val name by vm.name.collectAsStateWithLifecycle()
    val description by vm.description.collectAsStateWithLifecycle()
    val me by vm.me.collectAsStateWithLifecycle()
    val done by vm.done.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(done) { if (done) onBack() }
    RentlyScaffold(topBar = { BackTopBar("Business account", onBack) }) { padding ->
        ContentWidth(modifier = Modifier.padding(padding)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                NoteCard(null, "Rent out stock as a shop or rental business. Business details are verified by our team before they appear on your listings.")
                me?.business?.verificationStatus?.let { KeyValue("Status", it.replaceFirstChar { c -> c.uppercase() }) }
                RentlyTextField(name, vm::setName, "Business name")
                RentlyTextField(description, vm::setDescription, "What do you rent? (optional)", singleLine = false, minLines = 3)
                PrimaryButton("Save", vm::save, Modifier.fillMaxWidth(), loading = busy)
            }
        }
    }
}

// ---------- Saved & recent ----------

@Composable
fun SavedScreen(onBack: () -> Unit, onOpenProduct: (String) -> Unit, vm: SavedViewModel = hiltViewModel()) {
    val saved by vm.saved.collectAsStateWithLifecycle()
    val recent by vm.recent.collectAsStateWithLifecycle()
    RentlyScaffold(topBar = { BackTopBar("Saved items", onBack) }) { padding ->
        if (saved.isEmpty() && recent.isEmpty()) {
            EmptyState(Icons.Outlined.FavoriteBorder, "Nothing saved yet", "Tap the heart on any item to keep it here. Saved items stay on this device.", Modifier.padding(padding))
            return@RentlyScaffold
        }
        LazyVerticalGrid(
            columns = GridCells.Adaptive(160.dp),
            contentPadding = PaddingValues(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize().padding(padding),
        ) {
            if (saved.isNotEmpty()) item(span = { GridItemSpan(maxLineSpan) }) { SectionTitle("Saved") }
            items(saved, key = { "s" + it.id }) { s ->
                LibraryTile(s.name, s.imageUrl, Money.perUnit(s.pricePaise, s.unit), { onOpenProduct(s.id) }) {
                    TextButton(onClick = { vm.unsave(s) }) { Text("Remove") }
                }
            }
            if (recent.isNotEmpty()) item(span = { GridItemSpan(maxLineSpan) }) {
                SectionTitle("Recently viewed") { TextButton(onClick = { vm.clearRecent() }) { Text("Clear") } }
            }
            items(recent, key = { "r" + it.id }) { r -> LibraryTile(r.name, r.imageUrl, Money.perUnit(r.pricePaise, r.unit), { onOpenProduct(r.id) }) }
        }
    }
}

@Composable
private fun LibraryTile(name: String, image: String?, price: String, onClick: () -> Unit, action: (@Composable () -> Unit)? = null) {
    Column(Modifier.clip(MaterialTheme.shapes.large).clickable(onClick = onClick)) {
        NetImage(image, name, Modifier.fillMaxWidth().aspectRatio(1f).clip(MaterialTheme.shapes.large))
        Text(name, style = MaterialTheme.typography.titleSmall, maxLines = 2, modifier = Modifier.padding(top = 6.dp))
        Text(price, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        action?.invoke()
    }
}

// ---------- Notifications ----------

@Composable
fun NotificationsScreen(onBack: () -> Unit, onOpenLink: (String?) -> Unit, vm: NotificationsViewModel = hiltViewModel()) {
    val state by vm.list.state.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    RentlyScaffold(topBar = {
        BackTopBar("Notifications", onBack) { TextButton(onClick = vm::markAllRead, enabled = state.items.any { it.readAt == null }) { Text("Mark all read") } }
    }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                state.initialLoading -> LoadingState()
                state.error != null && state.items.isEmpty() -> ErrorState(state.error!!, vm.list::retry, offline = state.offline)
                state.items.isEmpty() -> EmptyState(Icons.Outlined.NotificationsNone, "You're all caught up", "Booking updates, messages and listing reviews appear here.")
                else -> LazyColumn(Modifier.fillMaxSize().testTag("notifications_list")) {
                    items(state.items, key = { it.id }) { n ->
                        ListRow(
                            headline = { Text(n.title, fontWeight = if (n.readAt == null) FontWeight.SemiBold else FontWeight.Normal) },
                            supporting = {
                                Column {
                                    n.body?.let { Text(it, maxLines = 3) }
                                    Text(Dates.relative(n.createdAt), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            },
                            leading = {
                                Box(Modifier.size(10.dp).clip(androidx.compose.foundation.shape.CircleShape).then(
                                    if (n.readAt == null) Modifier.background(MaterialTheme.colorScheme.primary) else Modifier,
                                ))
                            },
                            modifier = Modifier.clickable { vm.open(n); onOpenLink(n.link) },
                        )
                        HorizontalDivider()
                    }
                    if (state.hasMore) item {
                        LaunchedEffect(state.items.size) { vm.list.loadMore() }
                        Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    }
                }
            }
        }
    }
}

// ---------- Settings ----------

@Composable
fun SettingsScreen(onBack: () -> Unit, vm: SettingsViewModel = hiltViewModel()) {
    val settings by vm.state.collectAsStateWithLifecycle()
    val serverInput by vm.serverInput.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    RentlyScaffold(topBar = { BackTopBar("Settings", onBack) }) { padding ->
        ContentWidth(modifier = Modifier.padding(padding)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                SectionTitle("Appearance")
                Column {
                    listOf(ThemeMode.System to "Use device setting", ThemeMode.Light to "Light", ThemeMode.Dark to "Dark").forEach { (mode, label) ->
                        Row(Modifier.fillMaxWidth().selectable(settings?.themeMode == mode, role = Role.RadioButton) { vm.setTheme(mode) }, verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = settings?.themeMode == mode, onClick = null)
                            Spacer(Modifier.width(8.dp))
                            Text(label, modifier = Modifier.padding(vertical = 10.dp))
                        }
                    }
                }
                if (vm.allowCustomServer) {
                    HorizontalDivider()
                    SectionTitle("Server (debug builds)")
                    Text(
                        "Use http://127.0.0.1:3000 with `adb reverse tcp:3000 tcp:3000`, http://10.0.2.2:3000 on the emulator, or your computer's LAN address.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    RentlyTextField(serverInput, vm::setServerInput, "Server address", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.testTag("server_field"))
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        PrimaryButton("Test and save", vm::saveServer, Modifier.weight(1f), loading = busy)
                        SecondaryButton("Reset", vm::resetServer, Modifier.weight(1f), enabled = !busy)
                    }
                    KeyValue("Current", vm.currentServer)
                }
                HorizontalDivider()
                KeyValue("App version", vm.version)
            }
        }
    }
}

// ---------- Public user profile ----------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UserScreen(onBack: () -> Unit, onOpenProduct: (String) -> Unit, signedIn: Boolean, vm: UserViewModel = hiltViewModel()) {
    val user by vm.user.collectAsStateWithLifecycle()
    var report by remember { mutableStateOf(false) }
    CollectMessages(vm.messages)
    RentlyScaffold(topBar = {
        BackTopBar("Profile", onBack) {
            if (signedIn) IconButton(onClick = { report = true }) { Icon(Icons.Outlined.Flag, contentDescription = "Report member") }
        }
    }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = user) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, { vm.load() }, offline = s.offline)
                is Load.Ready -> {
                    val u = s.data
                    LazyVerticalGrid(
                        columns = GridCells.Adaptive(168.dp),
                        contentPadding = PaddingValues(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Avatar(u.profile.displayName, u.profile.avatarUrl, 64.dp)
                                    Spacer(Modifier.width(14.dp))
                                    Column {
                                        Text(u.profile.businessName ?: u.profile.displayName, style = MaterialTheme.typography.titleLarge)
                                        Text("Member since ${Dates.monthYear(u.profile.memberSince)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                                u.profile.bio?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                    VerifiedBadge("Email", u.profile.emailVerified)
                                    VerifiedBadge("Phone", u.profile.phoneVerified)
                                    VerifiedBadge("ID", u.profile.identityVerified)
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    RentlyCard(Modifier.weight(1f)) {
                                        Text("As owner", style = MaterialTheme.typography.labelLarge)
                                        RatingText(u.ownerReputation?.avgRating, u.ownerReputation?.reviewCount ?: 0)
                                        Text("${u.ownerReputation?.completedRentals ?: 0} rentals", style = MaterialTheme.typography.bodySmall)
                                    }
                                    RentlyCard(Modifier.weight(1f)) {
                                        Text("As renter", style = MaterialTheme.typography.labelLarge)
                                        RatingText(u.renterReputation?.avgRating, u.renterReputation?.reviewCount ?: 0)
                                        Text("${u.renterReputation?.completedRentals ?: 0} rentals", style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                                (u.reviewsAsOwner + u.reviewsAsRenter).takeIf { it.isNotEmpty() }?.let { reviews ->
                                    SectionTitle("Reviews")
                                    reviews.take(6).forEach { ReviewItem(it) }
                                }
                                if (u.listings.isNotEmpty()) SectionTitle("Listings")
                            }
                        }
                        items(u.listings, key = { it.id }) { ProductCard(it, onClick = { onOpenProduct(it.id) }) }
                    }
                }
            }
        }
    }
    if (report) ReportDialog("this member", vm::report) { report = false }
}
