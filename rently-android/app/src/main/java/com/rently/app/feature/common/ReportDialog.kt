package com.rently.app.feature.common

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.rently.app.core.designsystem.RentlyTextField

val REPORT_REASONS = listOf(
    "fraud" to "Scam or fraud",
    "unsafe" to "Unsafe or prohibited item",
    "abusive" to "Abusive or offensive",
    "fake_review" to "Fake review",
    "spam" to "Spam",
    "privacy" to "Shares private information",
    "other" to "Something else",
)

/** Reports a product, user, review or message to Rently's moderators (POST /reports). */
@Composable
fun ReportDialog(what: String, onSubmit: (reason: String, details: String) -> Unit, onDismiss: () -> Unit) {
    var reason by remember { mutableStateOf<String?>(null) }
    var details by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Report $what") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Reports are confidential. Our team reviews every report.", style = MaterialTheme.typography.bodyMedium)
                REPORT_REASONS.forEach { (key, label) ->
                    Row(
                        Modifier.fillMaxWidth().selectable(reason == key, role = Role.RadioButton) { reason = key },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = reason == key, onClick = null)
                        Text(label, modifier = Modifier.padding(start = 8.dp, top = 10.dp, bottom = 10.dp))
                    }
                }
                RentlyTextField(details, { details = it.take(2000) }, "Details (optional)", singleLine = false, minLines = 2)
            }
        },
        confirmButton = {
            TextButton(enabled = reason != null, onClick = { onSubmit(reason!!, details); onDismiss() }) { Text("Send report") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
