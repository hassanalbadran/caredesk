package com.hasn2mr.caredesk.admin.ui.folders

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.unit.dp
import com.hasn2mr.caredesk.admin.data.ActivityData
import com.hasn2mr.caredesk.admin.data.HubResult
import com.hasn2mr.caredesk.admin.data.ManagerRepo
import com.hasn2mr.caredesk.admin.data.PatientDetail
import com.hasn2mr.caredesk.admin.data.PatientsData
import com.hasn2mr.caredesk.admin.data.TeamData
import com.hasn2mr.caredesk.admin.ui.common.GlassCard
import com.hasn2mr.caredesk.admin.ui.common.Header
import com.hasn2mr.caredesk.admin.ui.common.Pill
import com.hasn2mr.caredesk.admin.ui.common.tr
import com.hasn2mr.caredesk.admin.ui.home.errText
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.enter
import com.hasn2mr.caredesk.admin.ui.theme.glass
import com.hasn2mr.caredesk.admin.ui.theme.pressable
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.util.Date

/** The centre's "folders": patients, team (therapists / devices / doctors), activity log. Each opens its own list. */
@Composable
fun FoldersScreen(onOpen: (String) -> Unit) {
    val items = listOf(
        Triple("patients", tr("المرضى", "Patients"), tr("الملفات والجلسات", "Files and sessions")),
        Triple("team", tr("الفريق", "Team"), tr("المعالجون والأجهزة والأطباء", "Therapists, devices, doctors")),
        Triple("staff", tr("الكادر والحضور", "Staff & attendance"), tr("حضور المعالجين والأطباء وجلساتهم", "Therapist and doctor attendance and sessions")),
        Triple("doctors", tr("طوابير الأطباء", "Doctor queues"), tr("الانتظار والدخول والتأجيل والانتهاء", "Waiting, in room, postponed, done")),
        Triple("plane", tr("متابعة Plane", "Plane follow-up"), tr("التأخير والإجازات والأوقات الفارغة", "Delays, days off, free time")),
        Triple("history", tr("سجل اليوم", "Day journal"), tr("ما جرى في أي تاريخ", "What happened on any date")),
        Triple("activity", tr("السجل", "Activity"), tr("كل ما يحدث في المركز", "Everything happening at the centre")),
    )
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(tr("المجلدات", "Folders"))
        items.forEachIndexed { i, (k, t, s) ->
            Column(Modifier.fillMaxWidth().enter(i).glass().pressable { onOpen(k) }.padding(Grid.gap + 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(t, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
                Text(s, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Box(Modifier.padding(bottom = 120.dp))
    }
}

@Composable
fun PatientsScreen(repo: ManagerRepo, onBack: () -> Unit, onOpen: (Long) -> Unit) {
    val cs = MaterialTheme.colorScheme
    var q by remember { mutableStateOf("") }
    var state by remember { mutableStateOf<HubResult<PatientsData>?>(null) }
    LaunchedEffect(q) { delay(250); state = repo.get<PatientsData>("patients", mapOf("q" to q)) }
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(tr("المرضى", "Patients"), onBack = onBack)
        Box(Modifier.fillMaxWidth().glass(androidx.compose.foundation.shape.RoundedCornerShape(Grid.chip)).padding(Grid.gap)) {
            if (q.isEmpty()) Text(tr("بحث بالاسم أو الهاتف", "Search name or phone"), color = cs.onSurfaceVariant)
            BasicTextField(q, { q = it }, textStyle = MaterialTheme.typography.bodyLarge.copy(color = cs.onSurface), cursorBrush = SolidColor(cs.primary), singleLine = true, modifier = Modifier.fillMaxWidth())
        }
        when (val s = state) {
            null -> Text("…", color = cs.onSurfaceVariant)
            is HubResult.Err -> GlassCard { Text(errText(s.code), color = cs.onSurfaceVariant) }
            is HubResult.Ok -> LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 120.dp)) {
                items(s.value.patients, key = { it.id }) { p ->
                    Row(Modifier.fillMaxWidth().glass(androidx.compose.foundation.shape.RoundedCornerShape(20.dp)).pressable { onOpen(p.id) }.padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                            Text(listOfNotNull(p.phone, p.next?.let { tr("القادمة $it", "Next $it") }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                        }
                        Text(p.sessions.toString(), style = MaterialTheme.typography.titleMedium, color = cs.primary)
                    }
                }
            }
        }
    }
}

@Composable
fun PatientScreen(repo: ManagerRepo, id: Long, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var state by remember { mutableStateOf<HubResult<PatientDetail>?>(null) }
    LaunchedEffect(id) { state = repo.get<PatientDetail>("patient", mapOf("id" to id.toString())) }
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        when (val s = state) {
            null -> { Header("…", onBack = onBack) }
            is HubResult.Err -> { Header(tr("المريض", "Patient"), onBack = onBack); GlassCard { Text(errText(s.code), color = cs.onSurfaceVariant) } }
            is HubResult.Ok -> {
                val p = s.value.patient
                Header(p.name, listOfNotNull(p.age?.let { tr("$it سنة", "$it y") }, p.phone).joinToString(" · "), onBack = onBack)
                if (!p.address.isNullOrBlank() || !p.notes.isNullOrBlank()) GlassCard { listOf(p.address, p.notes).filter { !it.isNullOrBlank() }.forEach { Text(it!!, color = cs.onSurface) } }
                Text(tr("الجلسات", "Sessions"), style = MaterialTheme.typography.titleSmall, color = cs.onSurfaceVariant, modifier = Modifier.padding(horizontal = Grid.unit))
                s.value.sessions.forEachIndexed { i, x ->
                    Row(Modifier.fillMaxWidth().enter(i).glass(androidx.compose.foundation.shape.RoundedCornerShape(20.dp)).padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(x.date + "  " + x.time, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                            Text(listOfNotNull(x.type, x.device, x.therapist).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                        }
                        Text(com.hasn2mr.caredesk.admin.ui.common.statusLabel(x.status, false), style = MaterialTheme.typography.labelMedium, color = cs.primary)
                    }
                }
                Box(Modifier.padding(bottom = 40.dp))
            }
        }
    }
}

@Composable
fun TeamScreen(repo: ManagerRepo, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var tab by remember { mutableStateOf(0) }
    var state by remember { mutableStateOf<HubResult<TeamData>?>(null) }
    LaunchedEffect(Unit) { state = repo.get<TeamData>("team") }
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(tr("الفريق", "Team"), onBack = onBack)
        Row(horizontalArrangement = Arrangement.spacedBy(Grid.unit)) {
            Pill(tr("المعالجون", "Therapists"), tab == 0, { tab = 0 }); Pill(tr("الأجهزة", "Devices"), tab == 1, { tab = 1 }); Pill(tr("الأطباء", "Doctors"), tab == 2, { tab = 2 })
        }
        when (val s = state) {
            null -> Text("…", color = cs.onSurfaceVariant)
            is HubResult.Err -> GlassCard { Text(errText(s.code), color = cs.onSurfaceVariant) }
            is HubResult.Ok -> {
                val rows: List<Triple<String, String, Int>> = when (tab) {
                    0 -> s.value.therapists.map { Triple(it.name, listOfNotNull(it.start, it.end).joinToString("–"), it.today) }
                    1 -> s.value.devices.map { Triple(it.name, "", it.today) }
                    else -> s.value.doctors.map { Triple(it.name, listOfNotNull(it.start, it.end).joinToString("–"), it.today) }
                }
                LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 120.dp)) {
                    items(rows) { (n, sub, today) ->
                        Row(Modifier.fillMaxWidth().glass(androidx.compose.foundation.shape.RoundedCornerShape(20.dp)).padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(n, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                                if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                            }
                            Text(tr("اليوم $today", "Today $today"), style = MaterialTheme.typography.labelMedium, color = cs.primary)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ActivityScreen(repo: ManagerRepo, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var state by remember { mutableStateOf<HubResult<ActivityData>?>(null) }
    LaunchedEffect(Unit) { while (true) { state = repo.get<ActivityData>("activity", mapOf("limit" to "80")); delay(30_000) } }
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(tr("السجل", "Activity"), onBack = onBack)
        when (val s = state) {
            null -> Text("…", color = cs.onSurfaceVariant)
            is HubResult.Err -> GlassCard { Text(errText(s.code), color = cs.onSurfaceVariant) }
            is HubResult.Ok -> LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 120.dp)) {
                items(s.value.items, key = { it.id }) { a ->
                    Row(Modifier.fillMaxWidth().glass(androidx.compose.foundation.shape.RoundedCornerShape(18.dp)).padding(Grid.gap), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(a.action, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                            Text(listOfNotNull(a.actor, a.entity).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                        }
                        Text(DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(a.ts)), style = MaterialTheme.typography.labelSmall, color = cs.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
