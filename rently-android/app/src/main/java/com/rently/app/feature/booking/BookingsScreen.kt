package com.rently.app.feature.booking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.EventNote
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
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
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.StatusChip
import com.rently.app.core.network.BookingSummaryDto
import com.rently.app.core.ui.PageResult
import com.rently.app.core.ui.Pager
import com.rently.app.core.ui.RentlyViewModel
import com.rently.app.core.util.Dates
import com.rently.app.core.util.Money
import com.rently.app.data.BookingRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject

@HiltViewModel
class BookingsViewModel @Inject constructor(private val repo: BookingRepository) : RentlyViewModel() {
    private val _role = MutableStateFlow("renter")
    val role: StateFlow<String> = _role.asStateFlow()

    val list = Pager(viewModelScope) { page ->
        val r = repo.list(_role.value, page)
        PageResult(r.items, r.hasMore, r.total)
    }

    fun setRole(role: String) {
        if (role == _role.value) return
        _role.value = role
        list.refresh()
    }

    fun refresh(spinner: Boolean = false) = list.refresh(spinner)
}

@Composable
fun BookingsScreen(onOpen: (String) -> Unit, initialRole: String? = null, vm: BookingsViewModel = hiltViewModel()) {
    val role by vm.role.collectAsStateWithLifecycle()
    val state by vm.list.state.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(initialRole) { initialRole?.let(vm::setRole) }
    LifecycleResumeEffect(Unit) {
        vm.refresh()
        onPauseOrDispose { }
    }
    val grid = rememberLazyGridState()
    val nearEnd by remember { derivedStateOf { (grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0) >= grid.layoutInfo.totalItemsCount - 4 } }
    LaunchedEffect(nearEnd, state.items.size) { if (nearEnd && state.items.isNotEmpty()) vm.list.loadMore() }

    RentlyScaffold(topBar = { TopAppBar(title = { Text("Rentals") }) }) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
                listOf("renter" to "Renting", "owner" to "Lending").forEachIndexed { i, (key, label) ->
                    SegmentedButton(
                        selected = role == key,
                        onClick = { vm.setRole(key) },
                        shape = SegmentedButtonDefaults.itemShape(i, 2),
                        modifier = Modifier.testTag("role_$key"),
                    ) { Text(label) }
                }
            }
            PullToRefreshBox(isRefreshing = state.refreshing, onRefresh = { vm.refresh(true) }, modifier = Modifier.fillMaxSize()) {
                when {
                    state.initialLoading -> LoadingState()
                    state.error != null && state.items.isEmpty() -> ErrorState(state.error!!, vm.list::retry, offline = state.offline)
                    state.items.isEmpty() -> EmptyState(
                        Icons.AutoMirrored.Outlined.EventNote,
                        if (role == "renter") "No rentals yet" else "No requests yet",
                        if (role == "renter") "When you request an item, it appears here with every step of the rental."
                        else "When someone requests one of your items, you can accept or decline it here.",
                    )
                    else -> LazyVerticalGrid(
                        columns = GridCells.Adaptive(360.dp),
                        state = grid,
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxSize().testTag("bookings_list"),
                    ) {
                        items(state.items, key = { it.id }) { BookingRow(it, role) { onOpen(it.id) } }
                        if (state.loadingMore) item(span = { GridItemSpan(maxLineSpan) }) {
                            Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun BookingRow(b: BookingSummaryDto, role: String, onClick: () -> Unit) {
    RentlyCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            NetImage(b.coverUrl, null, Modifier.size(64.dp).clip(MaterialTheme.shapes.medium))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(b.productName, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(Dates.range(b.startAt, b.endAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StatusChip(b.bookingStatus)
                    Spacer(Modifier.weight(1f))
                    Text(
                        if (role == "owner" && b.ownerPayoutPaise != null) "You earn ${Money.format(b.ownerPayoutPaise)}" else Money.format(b.totalAmountPaise),
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
            }
        }
    }
}
