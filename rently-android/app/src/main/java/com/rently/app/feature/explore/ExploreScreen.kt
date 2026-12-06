package com.rently.app.feature.explore

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.SearchOff
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDateRangePickerState
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.material3.rememberSliderState
import kotlin.math.roundToInt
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
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.EmptyState
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.OfflineBanner
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.ProductCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTextField
import com.rently.app.core.network.ConfigDto
import com.rently.app.core.util.Dates
import com.rently.app.domain.SearchFilters
import com.rently.app.domain.SortOption
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@Composable
fun ExploreScreen(onOpenProduct: (String) -> Unit, onBack: (() -> Unit)?, vm: ExploreViewModel = hiltViewModel()) {
    val filters by vm.filters.collectAsStateWithLifecycle()
    val results by vm.results.state.collectAsStateWithLifecycle()
    val config by vm.config.collectAsStateWithLifecycle()
    val area by vm.area.collectAsStateWithLifecycle()
    val saved by vm.savedIds.collectAsStateWithLifecycle()
    var showFilters by rememberSaveable { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    CollectMessages(vm.messages)

    val grid = rememberLazyGridState()
    val nearEnd by remember { derivedStateOf { (grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0) >= grid.layoutInfo.totalItemsCount - 6 } }
    LaunchedEffect(nearEnd, results.items.size) { if (nearEnd && results.items.isNotEmpty()) vm.results.loadMore() }

    RentlyScaffold(
        topBar = {
            Column(Modifier.padding(top = 8.dp)) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (onBack != null) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back") }
                    OutlinedTextField(
                        value = filters.query,
                        onValueChange = vm::setQuery,
                        placeholder = { Text("Search items near ${area?.name ?: "you"}") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                        trailingIcon = {
                            if (filters.query.isNotEmpty()) IconButton(onClick = { vm.setQuery("") }) { Icon(Icons.Filled.Close, contentDescription = "Clear search") }
                        },
                        singleLine = true,
                        shape = MaterialTheme.shapes.extraLarge,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
                        modifier = Modifier.weight(1f).padding(horizontal = 8.dp).testTag("search_field"),
                    )
                    IconButton(onClick = { showFilters = true }, modifier = Modifier.testTag("filters_button")) {
                        BadgedBox(badge = { if (filters.activeCount > 0) Badge { Text(filters.activeCount.toString()) } }) {
                            Icon(Icons.Outlined.Tune, contentDescription = "Filters and sort")
                        }
                    }
                }
                CategoryChips(config, filters.category, vm::setCategory)
                OfflineBanner(results.fromCache)
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                results.initialLoading -> LoadingState()
                results.error != null && results.items.isEmpty() -> ErrorState(results.error!!, vm.results::retry, offline = results.offline)
                results.items.isEmpty() -> EmptyState(
                    Icons.Outlined.SearchOff,
                    "No items match",
                    "Try a different search, a wider distance or fewer filters.",
                ) { if (filters.activeCount > 0) OutlinedButton(onClick = vm::clearFilters) { Text("Clear filters") } }
                else -> LazyVerticalGrid(
                    columns = GridCells.Adaptive(168.dp),
                    state = grid,
                    contentPadding = PaddingValues(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize().testTag("explore_grid"),
                ) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        Text(
                            "${results.total} item${if (results.total == 1) "" else "s"} · ${filters.sort.label}",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    items(results.items, key = { it.id }) { item ->
                        ProductCard(item, onClick = { onOpenProduct(item.id) }, saved = item.id in saved, onToggleSave = { vm.toggleSave(item) })
                    }
                    if (results.loadingMore) item(span = { GridItemSpan(maxLineSpan) }) {
                        Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    }
                }
            }
        }
    }

    if (showFilters) {
        FiltersSheet(
            initial = filters,
            conditions = config?.conditions.orEmpty(),
            onApply = { vm.apply(it); showFilters = false },
            onDismiss = { showFilters = false },
        )
    }
}

@Composable
private fun CategoryChips(config: ConfigDto?, selected: String?, onSelect: (String?) -> Unit) {
    val categories = config?.categories?.filter { it.isActive }.orEmpty()
    if (categories.isEmpty()) return
    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        item { FilterChip(selected = selected == null, onClick = { onSelect(null) }, label = { Text("All") }) }
        items(categories, key = { it.id }) { c ->
            FilterChip(selected = selected == c.slug, onClick = { onSelect(if (selected == c.slug) null else c.slug) }, label = { Text(c.name) })
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun FiltersSheet(initial: SearchFilters, conditions: Map<String, String>, onApply: (SearchFilters) -> Unit, onDismiss: () -> Unit) {
    var f by remember { mutableStateOf(initial) }
    var datePicker by remember { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberBottomSheetState(initialValue = SheetValue.Hidden, enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded))) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 24.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Filters", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                TextButton(onClick = { f = SearchFilters(query = f.query, category = f.category) }) { Text("Reset") }
            }

            Text("Sort by", style = MaterialTheme.typography.titleSmall)
            Column {
                SortOption.entries.forEach { s ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = f.sort == s, onClick = { f = f.copy(sort = s) })
                        Text(s.label)
                    }
                }
            }
            HorizontalDivider()

            Text("Price per unit (₹)", style = MaterialTheme.typography.titleSmall)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                RentlyTextField(f.minPrice, { f = f.copy(minPrice = it.filter { c -> c.isDigit() }.take(7)) }, "Min", Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                RentlyTextField(f.maxPrice, { f = f.copy(maxPrice = it.filter { c -> c.isDigit() }.take(7)) }, "Max", Modifier.weight(1f), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            }

            Text("Distance: within ${f.radiusKm} km", style = MaterialTheme.typography.titleSmall)
            val radius = rememberSliderState(value = f.radiusKm.toFloat(), steps = 13, trackRange = 1f..15f)
            Slider(state = radius, onValueChange = { v -> radius.value = v; f = f.copy(radiusKm = v.roundToInt()) })

            Text("Dates", style = MaterialTheme.typography.titleSmall)
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(onClick = { datePicker = true }) {
                    Text(
                        if (f.startDate != null && f.endDate != null) "${f.startDate} → ${f.endDate}" else "Available on…",
                    )
                }
                if (f.startDate != null) TextButton(onClick = { f = f.copy(startDate = null, endDate = null) }) { Text("Clear") }
            }

            Text("Condition", style = MaterialTheme.typography.titleSmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                conditions.forEach { (key, label) ->
                    FilterChip(
                        selected = key in f.conditions,
                        onClick = { f = f.copy(conditions = if (key in f.conditions) f.conditions - key else f.conditions + key) },
                        label = { Text(label) },
                    )
                }
            }

            Text("Minimum rating", style = MaterialTheme.typography.titleSmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(null, 3, 4).forEach { r ->
                    FilterChip(selected = f.minOwnerRating == r, onClick = { f = f.copy(minOwnerRating = r) }, label = { Text(r?.let { "Owner $it★+" } ?: "Any owner") })
                }
                listOf(3, 4).forEach { r ->
                    FilterChip(
                        selected = f.minProductRating == r,
                        onClick = { f = f.copy(minProductRating = if (f.minProductRating == r) null else r) },
                        label = { Text("Item $r★+") },
                    )
                }
            }

            SwitchRow("Has a video", f.withVideo) { f = f.copy(withVideo = it) }
            SwitchRow("Delivery available", f.delivery) { f = f.copy(delivery = it) }

            PrimaryButton("Show results", { onApply(f) }, Modifier.fillMaxWidth().testTag("apply_filters"))
            Spacer(Modifier.height(8.dp))
        }
    }

    if (datePicker) {
        val state = rememberDateRangePickerState(
            initialSelectedStartDateMillis = f.startDate?.atStartOfDay()?.toInstant(ZoneOffset.UTC)?.toEpochMilli(),
            initialSelectedEndDateMillis = f.endDate?.atStartOfDay()?.toInstant(ZoneOffset.UTC)?.toEpochMilli(),
            selectableDates = object : androidx.compose.material3.SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean =
                    !Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate().isBefore(LocalDate.now(Dates.IST))
            },
        )
        DatePickerDialog(
            onDismissRequest = { datePicker = false },
            confirmButton = {
                TextButton(
                    enabled = state.selectedStartDateMillis != null && state.selectedEndDateMillis != null,
                    onClick = {
                        f = f.copy(
                            startDate = state.selectedStartDateMillis?.let(Dates::istDateFromUtcMillis),
                            endDate = state.selectedEndDateMillis?.let(Dates::istDateFromUtcMillis),
                        )
                        datePicker = false
                    },
                ) { Text("Apply") }
            },
            dismissButton = { TextButton(onClick = { datePicker = false }) { Text("Cancel") } },
        ) {
            DateRangePicker(state = state, modifier = Modifier.height(480.dp), title = { Text("Rental dates", Modifier.padding(16.dp)) })
        }
    }
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(8.dp))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
