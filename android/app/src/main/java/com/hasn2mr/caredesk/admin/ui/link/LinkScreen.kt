package com.hasn2mr.caredesk.admin.ui.link

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hasn2mr.caredesk.admin.R
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.enter
import com.hasn2mr.caredesk.admin.ui.theme.neo

private val Yellow = Color(0xFFFFF4C2)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LinkScreen(vm: LinkViewModel, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val ui by vm.ui.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.back)) }
            Text(stringResource(R.string.link_title), style = MaterialTheme.typography.headlineSmall, color = cs.onBackground, modifier = Modifier.weight(1f))
            IconButton(vm::refresh) { Icon(Icons.Outlined.Refresh, stringResource(R.string.sync)) }
        }
        when {
            !ui.configured -> Card { Text(stringResource(R.string.link_nohub), color = cs.onSurfaceVariant) }
            ui.error == "NO_CENTER" -> Card { Text(stringResource(R.string.link_nocenter), color = cs.onSurfaceVariant) }
            ui.loading -> Card { Text("…", color = cs.onSurfaceVariant) }
            else -> {
                val st = ui.status
                Card {
                    Text(ui.center.uppercase(), style = MaterialTheme.typography.titleMedium, color = cs.primary)
                    val online = st?.online == true
                    Text(stringResource(if (online) R.string.link_online else R.string.link_offline), color = if (online) cs.primary else cs.error)
                    st?.devices?.forEach { Text("${it.name} · v${it.version}", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant) }
                    if ((st?.queued ?: 0) > 0) Text(stringResource(R.string.link_queued, st?.queued ?: 0), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                    if (ui.error.isNotEmpty()) Text(ui.error, color = cs.error, style = MaterialTheme.typography.bodySmall)
                }
                val notifyBody = stringResource(R.string.link_notify_body)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val enabled = st?.online == true && ui.busy.isEmpty()
                    Button({ vm.run("ping") }, enabled = enabled) { Text(stringResource(R.string.link_ping)) }
                    OutlinedButton({ vm.notifyTest("CareDesk", notifyBody) }, enabled = enabled) { Text(stringResource(R.string.link_notify)) }
                    OutlinedButton({ vm.run("backup") }, enabled = enabled) { Text(stringResource(R.string.link_backup)) }
                }
                if (ui.message.isNotEmpty()) Text(ui.message, color = cs.onSurface)
                ui.summary?.let { s ->
                    Card {
                        Text(stringResource(R.string.link_summary) + " · " + s.date, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                        if (s.late.isEmpty() && s.off.isEmpty()) Text(stringResource(R.string.link_none), color = cs.onSurfaceVariant)
                        s.late.forEach { Text(it.text, color = Color(0xFF3A3000), modifier = Modifier.fillMaxWidth().background(Yellow, RoundedCornerShape(8.dp)).padding(8.dp)) }
                        s.off.forEach { Text("⚠️ ${it.therapist} — ${stringResource(R.string.link_off)} (${it.count})", color = cs.error) }
                        if (s.free.isNotEmpty()) Text(stringResource(R.string.link_free), style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                        s.free.forEach { f -> Text(f.name + ": " + f.gaps.joinToString("  ") { g -> "${g.start}–${g.end}" }, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant) }
                    }
                }
                if (ui.events.isNotEmpty()) Card {
                    Text(stringResource(R.string.link_events), style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                    ui.events.forEach { Text(it.name + " · " + java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(it.ts)), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant) }
                }
            }
        }
    }
}

@Composable
private fun Card(content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().enter().neo().padding(Grid.gap + 4.dp), verticalArrangement = Arrangement.spacedBy(Grid.unit), content = content)
}
