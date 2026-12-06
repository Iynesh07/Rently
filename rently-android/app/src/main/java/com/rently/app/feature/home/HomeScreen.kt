package com.rently.app.feature.home

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.EmptyState
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.OfflineBanner
import com.rently.app.core.designsystem.ProductCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.designsystem.categoryIcon
import com.rently.app.core.network.CategoryDto
import com.rently.app.core.util.Money

@Composable
fun HomeScreen(
    onOpenProduct: (String) -> Unit,
    onSearch: (query: String?, category: String?) -> Unit,
    onOpenNotifications: () -> Unit,
    vm: HomeViewModel = hiltViewModel(),
) {
    val config by vm.config.collectAsStateWithLifecycle()
    val area by vm.area.collectAsStateWithLifecycle()
    val feed by vm.feed.state.collectAsStateWithLifecycle()
    val me by vm.me.collectAsStateWithLifecycle()
    val recent by vm.recent.collectAsStateWithLifecycle()
    val saved by vm.savedIds.collectAsStateWithLifecycle()
    val serviceMessage by vm.serviceMessage.collectAsStateWithLifecycle()
    val locating by vm.locating.collectAsStateWithLifecycle()
    var areaSheet by rememberSaveable { mutableStateOf(false) }
    CollectMessages(vm.messages)

    val grid = rememberLazyGridState()
    val nearEnd by remember { derivedStateOf { (grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0) >= grid.layoutInfo.totalItemsCount - 6 } }
    LaunchedEffect(nearEnd, feed.items.size) { if (nearEnd && feed.items.isNotEmpty()) vm.feed.loadMore() }

    RentlyScaffold { padding ->
        PullToRefreshBox(
            isRefreshing = feed.refreshing,
            onRefresh = vm::refresh,
            modifier = Modifier.fillMaxSize().padding(padding),
        ) {
            LazyVerticalGrid(
                columns = GridCells.Adaptive(minSize = 168.dp),
                state = grid,
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize().testTag("home_grid"),
            ) {
                fullLine {
                    Header(
                        areaName = area?.name,
                        unread = me?.unreadNotifications ?: 0,
                        signedIn = me != null,
                        onArea = { areaSheet = true },
                        onNotifications = onOpenNotifications,
                    )
                }
                fullLine { SearchPill { onSearch(null, null) } }
                fullLine { OfflineBanner(feed.fromCache) }
                serviceMessage?.let { msg -> fullLine { NoteCard("Not live here yet", msg, tone = NoteTone.Warning) } }
                config?.let { c ->
                    fullLine { Categories(c.categories.filter { it.isActive }) { onSearch(null, it.slug) } }
                }
                if (recent.isNotEmpty()) {
                    fullLine {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            SectionTitle("Recently viewed")
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                items(recent, key = { it.id }) { r ->
                                    Column(Modifier.width(132.dp).clip(MaterialTheme.shapes.medium).clickable { onOpenProduct(r.id) }) {
                                        NetImage(r.imageUrl, r.name, Modifier.fillMaxWidth().aspectRatio(1f).clip(MaterialTheme.shapes.medium))
                                        Text(r.name, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
                                        Text(Money.perUnit(r.pricePaise, r.unit), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }
                fullLine {
                    SectionTitle(
                        if (area != null) "Available near ${area?.name}" else "Available to rent",
                        Modifier.padding(top = 8.dp),
                        action = { TextButton(onClick = { onSearch(null, null) }) { Text("See all") } },
                    )
                }
                when {
                    feed.initialLoading -> fullLine { LoadingState(Modifier.height(240.dp)) }
                    feed.error != null && feed.items.isEmpty() -> fullLine { ErrorState(feed.error!!, vm.feed::retry, offline = feed.offline) }
                    feed.items.isEmpty() -> fullLine {
                        EmptyState(
                            Icons.Outlined.Inventory2,
                            "Nothing listed nearby yet",
                            "Try another neighbourhood or be the first to list an item here.",
                        )
                    }
                    else -> {
                        items(feed.items, key = { it.id }) { item ->
                            ProductCard(
                                item,
                                onClick = { onOpenProduct(item.id) },
                                saved = item.id in saved,
                                onToggleSave = { vm.toggleSave(item) },
                            )
                        }
                        if (feed.loadingMore) fullLine {
                            Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                        }
                    }
                }
            }
        }
    }

    if (areaSheet) {
        AreaSheet(
            localities = config?.localities.orEmpty(),
            current = area,
            locating = locating,
            onUseLocation = vm::useDeviceLocation,
            onChoose = vm::chooseLocality,
            onDismiss = { areaSheet = false },
        )
    }
}

private fun LazyGridScope.fullLine(content: @Composable () -> Unit) {
    item(span = { GridItemSpan(maxLineSpan) }) { content() }
}

@Composable
private fun Header(areaName: String?, unread: Int, signedIn: Boolean, onArea: () -> Unit, onNotifications: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text("Rently", style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary)
            Row(
                Modifier.clip(MaterialTheme.shapes.small).clickable(role = Role.Button, onClick = onArea).padding(vertical = 4.dp)
                    .semantics { contentDescription = "Change area. Current: ${areaName ?: "not set"}" },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.LocationOn, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.width(4.dp))
                Text(areaName ?: "Choose your area", style = MaterialTheme.typography.labelLarge)
                Icon(Icons.Filled.KeyboardArrowDown, contentDescription = null, modifier = Modifier.size(18.dp))
            }
        }
        if (signedIn) {
            IconButton(onClick = onNotifications) {
                BadgedBox(badge = { if (unread > 0) Badge { Text(if (unread > 99) "99+" else unread.toString()) } }) {
                    Icon(Icons.Outlined.Notifications, contentDescription = "Notifications, $unread unread")
                }
            }
        }
    }
}

@Composable
private fun SearchPill(onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = Modifier.fillMaxWidth().height(52.dp).testTag("home_search"),
    ) {
        Row(Modifier.padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.Search, contentDescription = null)
            Spacer(Modifier.width(12.dp))
            Text("Search cameras, bikes, tools…", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun Categories(categories: List<CategoryDto>, onClick: (CategoryDto) -> Unit) {
    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(vertical = 4.dp)) {
        items(categories, key = { it.id }) { c ->
            Column(
                Modifier.width(84.dp).clip(MaterialTheme.shapes.medium).clickable { onClick(c) }.padding(vertical = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.primaryContainer, modifier = Modifier.size(56.dp)) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(categoryIcon(c.icon, c.slug), contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(c.name, style = MaterialTheme.typography.labelMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
