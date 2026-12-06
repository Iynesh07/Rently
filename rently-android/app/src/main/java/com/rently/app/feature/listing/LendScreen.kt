package com.rently.app.feature.listing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.EmptyState
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.designsystem.Pill
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTheme
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.network.DashboardDto
import com.rently.app.core.network.MyListingDto
import com.rently.app.core.ui.Load
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.core.util.Dates
import com.rently.app.core.util.Money
import com.rently.app.data.ListingRepository
import com.rently.app.data.ProfileRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class LendData(val dashboard: DashboardDto, val listings: List<MyListingDto>)

@HiltViewModel
class LendViewModel @Inject constructor(private val listings: ListingRepository, private val profile: ProfileRepository) : RentlyViewModel() {
    private val _data = MutableStateFlow<Load<LendData>>(Load.Loading)
    val data: StateFlow<Load<LendData>> = _data.asStateFlow()
    private val _refreshing = MutableStateFlow(false)
    val refreshing: StateFlow<Boolean> = _refreshing.asStateFlow()
    private val _created = MutableStateFlow<String?>(null)
    val created: StateFlow<String?> = _created.asStateFlow()

    fun load(spinner: Boolean = false) {
        viewModelScope.launch {
            _refreshing.value = spinner
            loadInto(_data, showLoading = _data.value !is Load.Ready) {
                val d = async { profile.dashboard() }
                val l = async { listings.mine() }
                LendData(d.await(), l.await())
            }
            _refreshing.value = false
        }
    }

    fun create() = action { _created.value = listings.create() }
    fun consumeCreated() { _created.value = null }
}

@Composable
fun LendScreen(onOpenListing: (String) -> Unit, onOpenRequests: () -> Unit, vm: LendViewModel = hiltViewModel()) {
    val data by vm.data.collectAsStateWithLifecycle()
    val refreshing by vm.refreshing.collectAsStateWithLifecycle()
    val created by vm.created.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LifecycleResumeEffect(Unit) {
        vm.load()
        onPauseOrDispose { }
    }
    LaunchedEffect(created) { created?.let { onOpenListing(it); vm.consumeCreated() } }

    RentlyScaffold(
        topBar = { TopAppBar(title = { Text("Lend") }) },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { if (!busy) vm.create() },
                icon = { Icon(Icons.Filled.Add, contentDescription = null) },
                text = { Text("List an item") },
                modifier = Modifier.testTag("create_listing"),
            )
        },
    ) { padding ->
        PullToRefreshBox(isRefreshing = refreshing, onRefresh = { vm.load(true) }, modifier = Modifier.fillMaxSize().padding(padding)) {
            when (val s = data) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(s.message, { vm.load() }, offline = s.offline)
                is Load.Ready -> LazyVerticalGrid(
                    columns = GridCells.Adaptive(340.dp),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    item(span = { GridItemSpan(maxLineSpan) }) { Dashboard(s.data.dashboard, onOpenRequests) }
                    item(span = { GridItemSpan(maxLineSpan) }) { SectionTitle("Your listings") }
                    if (s.data.listings.isEmpty()) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            EmptyState(Icons.Outlined.Storefront, "Nothing listed yet", "Earn from things you don't use every day. Listing takes a few minutes.")
                        }
                    }
                    items(s.data.listings, key = { it.id }) { ListingRow(it) { onOpenListing(it.id) } }
                }
            }
        }
    }
}

@Composable
private fun Dashboard(d: DashboardDto, onOpenRequests: () -> Unit) {
    val o = d.owner
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RentlyCard {
            Text("Earnings from completed rentals", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(Money.format(o.grossProceedsPaise), style = MaterialTheme.typography.headlineMedium)
            Spacer(Modifier.size(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Stat("Requests", o.pendingRequests, Modifier.weight(1f))
                Stat("Upcoming", o.confirmed, Modifier.weight(1f))
                Stat("Active", o.active, Modifier.weight(1f))
                Stat("Done", o.completed, Modifier.weight(1f))
            }
            if (o.pendingRequests > 0) {
                TextButton(onClick = onOpenRequests) { Text("Review ${o.pendingRequests} pending request${if (o.pendingRequests == 1) "" else "s"}") }
            }
        }
    }
}

@Composable
private fun Stat(label: String, value: Int, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value.toString(), style = MaterialTheme.typography.titleLarge)
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun ListingRow(l: MyListingDto, onClick: () -> Unit) {
    val ext = RentlyTheme.extended
    val (label, bg, fg) = when (l.status) {
        "published" -> Triple("Live", ext.successContainer, ext.success)
        "pending_review" -> Triple("In review", ext.infoContainer, ext.info)
        "changes_requested" -> Triple("Changes requested", ext.warningContainer, ext.warning)
        "paused" -> Triple("Paused", MaterialTheme.colorScheme.surfaceVariant, MaterialTheme.colorScheme.onSurfaceVariant)
        "rejected" -> Triple("Not approved", MaterialTheme.colorScheme.errorContainer, MaterialTheme.colorScheme.error)
        else -> Triple("Draft", MaterialTheme.colorScheme.surfaceVariant, MaterialTheme.colorScheme.onSurfaceVariant)
    }
    RentlyCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            NetImage(l.coverUrl, null, Modifier.size(64.dp).clip(MaterialTheme.shapes.medium))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(l.name?.takeIf { it.isNotBlank() } ?: "Untitled item", style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    if (l.rentalPricePaise != null) Money.perUnit(l.rentalPricePaise, l.rentalUnit) else "No price yet",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Pill(label, bg, fg)
                    Spacer(Modifier.width(8.dp))
                    Text("${l.viewCount} views · ${Dates.relative(l.updatedAt)}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}
