package com.rently.app.feature.home

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.rently.app.core.designsystem.ListRow
import androidx.compose.ui.unit.dp
import com.rently.app.core.datastore.SelectedArea
import com.rently.app.core.network.LocalityDto

/** Lets the user use their device location or pick a launched neighbourhood. */
@Composable
fun AreaSheet(
    localities: List<LocalityDto>,
    current: SelectedArea?,
    locating: Boolean,
    onUseLocation: () -> Unit,
    onChoose: (LocalityDto) -> Unit,
    onDismiss: () -> Unit,
) {
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        if (grants.values.any { it }) onUseLocation()
    }
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            Text("Where are you renting?", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = 24.dp))
            Text(
                "We only use an approximate area. Exact addresses are shared after a booking is confirmed.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp),
            )
            ListRow(
                headline = { Text("Use my current location") },
                leading = {
                    if (locating) CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
                    else Icon(Icons.Outlined.MyLocation, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                },
                modifier = Modifier.clickable(enabled = !locating) {
                    permission.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION))
                },
            )
            HorizontalDivider()
            LazyColumn {
                items(localities, key = { it.id }) { l ->
                    ListRow(
                        headline = { Text(l.name) },
                        supporting = { Text(if (l.isEnabled) "${l.city} · ${l.pincodes.joinToString(", ")}" else "Coming soon") },
                        leading = { Icon(Icons.Outlined.LocationOn, contentDescription = null) },
                        trailing = {
                            if (current?.localityId == l.id) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Spacer(Modifier.width(4.dp))
                                    Text("Selected", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium)
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth().clickable { onChoose(l); onDismiss() },
                    )
                }
            }
        }
    }
}
