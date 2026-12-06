package com.rently.app.feature.booking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rently.app.core.designsystem.BackTopBar
import com.rently.app.core.designsystem.CollectMessages
import com.rently.app.core.designsystem.ContentWidth
import com.rently.app.core.designsystem.DateField
import com.rently.app.core.designsystem.ErrorState
import com.rently.app.core.designsystem.LoadingState
import com.rently.app.core.designsystem.NetImage
import com.rently.app.core.designsystem.NoteCard
import com.rently.app.core.designsystem.NoteTone
import com.rently.app.core.designsystem.PriceBreakdown
import com.rently.app.core.designsystem.PrimaryButton
import com.rently.app.core.designsystem.RentlyCard
import com.rently.app.core.designsystem.RentlyScaffold
import com.rently.app.core.designsystem.RentlyTextField
import com.rently.app.core.designsystem.SectionTitle
import com.rently.app.core.designsystem.TimeField
import com.rently.app.core.ui.Load
import com.rently.app.core.util.Dates
import com.rently.app.core.util.Money
import com.rently.app.domain.BookingStatus
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.size

@Composable
fun RequestScreen(onBack: () -> Unit, onCreated: (String) -> Unit, vm: RequestViewModel = hiltViewModel()) {
    val product by vm.product.collectAsStateWithLifecycle()
    val form by vm.form.collectAsStateWithLifecycle()
    val quote by vm.quote.collectAsStateWithLifecycle()
    val created by vm.created.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    CollectMessages(vm.messages)
    LaunchedEffect(created) { created?.let(onCreated) }

    RentlyScaffold(topBar = { BackTopBar("Request to rent", onBack) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val p = product) {
                Load.Loading -> LoadingState()
                is Load.Failed -> ErrorState(p.message, vm::load, offline = p.offline)
                is Load.Ready -> ContentWidth {
                    val d = p.data
                    Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(18.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            NetImage(d.media.firstOrNull { it.mediaType == "image" }?.mediaUrl, null, Modifier.size(64.dp).clip(MaterialTheme.shapes.medium))
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text(d.product.name.orEmpty(), style = MaterialTheme.typography.titleMedium)
                                Text(Money.perUnit(d.product.rentalPricePaise, d.product.rentalUnit), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }

                        SectionTitle("When do you need it?")
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            DateField("Start date", form.start.toLocalDate(), vm::setStartDate, Modifier.weight(1f))
                            TimeField("Start time", form.start.toLocalTime(), vm::setStartTime, Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            DateField("Return date", form.end.toLocalDate(), vm::setEndDate, Modifier.weight(1f), minDate = form.start.toLocalDate())
                            TimeField("Return time", form.end.toLocalTime(), vm::setEndTime, Modifier.weight(1f))
                        }
                        Text(
                            "${Dates.duration(form.start, form.end)} · times are in India Standard Time",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )

                        if (d.product.fulfilmentOptions.size > 1) {
                            SectionTitle("Handover")
                            Column {
                                d.product.fulfilmentOptions.forEach { option ->
                                    Row(
                                        Modifier.fillMaxWidth().selectable(form.fulfilment == option, role = Role.RadioButton) { vm.setFulfilment(option) }.padding(vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        RadioButton(selected = form.fulfilment == option, onClick = null)
                                        Spacer(Modifier.width(8.dp))
                                        Text(BookingStatus.fulfilmentLabel(option))
                                    }
                                }
                            }
                        }

                        RentlyCard(Modifier.testTag("quote_card")) {
                            Text("Price details", style = MaterialTheme.typography.titleSmall)
                            Spacer(Modifier.height(10.dp))
                            when (val q = quote) {
                                QuoteState.Idle, QuoteState.Loading -> Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator()
                                }
                                is QuoteState.Invalid -> NoteCard(null, q.message, tone = NoteTone.Warning)
                                is QuoteState.Ready -> {
                                    if (!q.quote.available) {
                                        NoteCard("Not available", "Those dates overlap another booking or a blocked period. Try different dates.", tone = NoteTone.Danger)
                                        Spacer(Modifier.height(10.dp))
                                    }
                                    PriceBreakdown(q.quote.lines, "Total due now", q.quote.totalPayablePaise)
                                    Spacer(Modifier.height(8.dp))
                                    Text(
                                        "You pay only after the owner accepts. The deposit is refunded after the return is checked.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }

                        RentlyTextField(
                            form.note, vm::setNote, "Message to the owner (optional)",
                            singleLine = false, minLines = 3,
                            supporting = "Say what you'll use it for. Phone numbers and emails are hidden until the booking is confirmed.",
                        )
                        d.cancellationCopy?.let { NoteCard("Cancellation policy", it) }
                        PrimaryButton(
                            "Send request",
                            vm::submit,
                            Modifier.fillMaxWidth().testTag("send_request"),
                            loading = busy,
                            enabled = (quote as? QuoteState.Ready)?.quote?.available == true,
                        )
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
    }
}
