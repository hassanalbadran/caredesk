package com.hasn2mr.caredesk.admin.ui.folders

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.hasn2mr.caredesk.admin.data.DoctorVisit
import com.hasn2mr.caredesk.admin.data.DoctorsData
import com.hasn2mr.caredesk.admin.data.HistoryData
import com.hasn2mr.caredesk.admin.data.HubResult
import com.hasn2mr.caredesk.admin.data.ManagerRepo
import com.hasn2mr.caredesk.admin.data.PlaneData
import com.hasn2mr.caredesk.admin.data.StaffData
import com.hasn2mr.caredesk.admin.ui.common.GlassCard
import com.hasn2mr.caredesk.admin.ui.common.Header
import com.hasn2mr.caredesk.admin.ui.common.Pill
import com.hasn2mr.caredesk.admin.ui.common.tr
import com.hasn2mr.caredesk.admin.ui.home.errText
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.glass
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.time.LocalDate
import java.util.Date

private val rowShape = RoundedCornerShape(20.dp)
private fun clock(ms: Long?): String = if (ms == null) "" else DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(ms))
private fun mmss(sec: Int): String = "%d:%02d".format(sec / 60, sec % 60)

/** Previous / today / next day switcher shared by the day-based screens. */
@Composable
private fun DayBar(date: String, onChange: (String) -> Unit) {
    val d = LocalDate.parse(date)
    Row(horizontalArrangement = Arrangement.spacedBy(Grid.unit), verticalAlignment = Alignment.CenterVertically) {
        Pill("‹", false, { onChange(d.minusDays(1).toString()) })
        Pill(date, true, { onChange(LocalDate.now().toString()) })
        Pill("›", false, { onChange(d.plusDays(1).toString()) })
    }
}

@Composable
private fun DayShell(title: String, date: String, onDate: (String) -> Unit, onBack: () -> Unit, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(title, onBack = onBack)
        DayBar(date, onDate)
        content()
    }
}

/** Loading / error / data switch shared by every screen below. */
@Composable
private fun <T> Loaded(state: HubResult<T>?, content: @Composable (T) -> Unit) {
    val cs = MaterialTheme.colorScheme
    when (state) {
        null -> Text("…", color = cs.onSurfaceVariant)
        is HubResult.Err -> GlassCard { Text(errText(state.code), color = cs.onSurfaceVariant) }
        is HubResult.Ok -> content(state.value)
    }
}

@Composable
fun StaffScreen(repo: ManagerRepo, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var date by remember { mutableStateOf(LocalDate.now().toString()) }
    var state by remember { mutableStateOf<HubResult<StaffData>?>(null) }
    LaunchedEffect(date) { while (true) { state = repo.get<StaffData>("staff", mapOf("date" to date)); delay(30_000) } }
    DayShell(tr("الكادر والحضور", "Staff & attendance"), date, { state = null; date = it }, onBack) {
        Loaded(state) { data ->
            LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = PaddingValues(bottom = 120.dp)) {
                items(data.staff, key = { it.kind + it.id }) { s ->
                    val status = when (s.status) {
                        "in" -> tr("حاضر", "Present")
                        "out" -> tr("انصرف", "Left")
                        "extra" -> tr("دوام إضافي", "Extra shift")
                        "off" -> tr("إجازة", "Off")
                        "absent" -> tr("غائب", "Absent")
                        "late_absent" -> tr("لم يحضر بعد", "Not in yet")
                        else -> tr("متوقع", "Expected")
                    }
                    val role = if (s.kind == "doctor") tr("طبيب", "Doctor") else tr("معالج", "Therapist")
                    val inTxt = if (s.inAt != null) tr("دخل ${clock(s.inAt)}", "In ${clock(s.inAt)}") else ""
                    val outTxt = if (s.out != null) tr("خرج ${clock(s.out)}", "Out ${clock(s.out)}") else ""
                    val lateTxt = if (s.late > 0) tr("تأخر ${s.late} د", "Late ${s.late} min") else ""
                    val sessTxt = if (s.sessions > 0) tr("الجلسات ${s.done}/${s.sessions}", "Sessions ${s.done}/${s.sessions}") else ""
                    Row(Modifier.fillMaxWidth().glass(rowShape).padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(s.name, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                            Text(listOf(role, s.ranges, inTxt, outTxt, lateTxt).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                            if (sessTxt.isNotBlank()) Text(sessTxt, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                        }
                        Text(status, style = MaterialTheme.typography.labelLarge, color = if (s.status == "absent" || s.status == "late_absent") cs.error else cs.primary)
                    }
                }
            }
        }
    }
}

@Composable
fun DoctorsScreen(repo: ManagerRepo, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var date by remember { mutableStateOf(LocalDate.now().toString()) }
    var state by remember { mutableStateOf<HubResult<DoctorsData>?>(null) }
    LaunchedEffect(date) { while (true) { state = repo.get<DoctorsData>("doctors", mapOf("date" to date)); delay(30_000) } }
    val noDoc = tr("بلا طبيب", "No doctor")
    DayShell(tr("طوابير الأطباء", "Doctor queues"), date, { state = null; date = it }, onBack) {
        Loaded(state) { data ->
            val groups = data.items.groupBy { if (it.doctor.isBlank()) noDoc else it.doctor }
            LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = PaddingValues(bottom = 120.dp)) {
                if (groups.isEmpty()) item { GlassCard { Text(tr("لا حجوزات في هذا اليوم.", "No bookings this day."), color = cs.onSurfaceVariant) } }
                groups.forEach { (doctor, rows) ->
                    item(key = "h$doctor") {
                        val done = rows.count { it.status == "finished" }
                        Row(Modifier.fillMaxWidth().padding(top = Grid.unit), verticalAlignment = Alignment.CenterVertically) {
                            Text(doctor, style = MaterialTheme.typography.titleMedium, color = cs.onSurface, modifier = Modifier.weight(1f))
                            Text(tr("$done/${rows.size} انتهوا", "$done/${rows.size} done"), style = MaterialTheme.typography.labelMedium, color = cs.onSurfaceVariant)
                        }
                    }
                    items(rows, key = { it.id }) { v -> VisitRow(v) }
                }
            }
        }
    }
}

@Composable
private fun VisitRow(v: DoctorVisit) {
    val cs = MaterialTheme.colorScheme
    val label = when (v.status) {
        "arrived" -> tr("ينتظر ${mmss(v.wait)}", "Waiting ${mmss(v.wait)}")
        "in_room" -> tr("عند الطبيب ${mmss(v.consult)}", "With doctor ${mmss(v.consult)}")
        "away" -> tr("خرج للفحص", "Away for test")
        "finished" -> tr("انتهى", "Done")
        else -> tr("محجوز", "Booked")
    }
    val color = when (v.status) {
        "arrived" -> Color(0xFFE6E6FA)
        "in_room" -> cs.primary
        "finished" -> cs.onSurfaceVariant
        "away" -> cs.tertiary
        else -> cs.onSurface
    }
    val awayTxt = if (v.away > 0) tr("تأجيل ×${v.away}", "Postponed ×${v.away}") else ""
    val waitTxt = if (v.status == "finished" && v.wait > 0) tr("انتظار ${mmss(v.wait)}", "Waited ${mmss(v.wait)}") else ""
    val extra = listOf(v.phone.orEmpty(), awayTxt, waitTxt).filter { it.isNotBlank() }.joinToString(" · ")
    Row(Modifier.fillMaxWidth().glass(rowShape).padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("${v.seq}", style = MaterialTheme.typography.titleMedium, color = cs.primary, modifier = Modifier.padding(end = Grid.gap))
        Column(Modifier.weight(1f)) {
            Text(v.patient, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
            if (extra.isNotBlank()) Text(extra, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
        }
        Text(label, style = MaterialTheme.typography.labelLarge, color = color)
    }
}

@Composable
fun PlaneScreen(repo: ManagerRepo, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var date by remember { mutableStateOf(LocalDate.now().toString()) }
    var state by remember { mutableStateOf<HubResult<PlaneData>?>(null) }
    LaunchedEffect(date) { while (true) { state = repo.get<PlaneData>("planeSummary", mapOf("date" to date)); delay(30_000) } }
    DayShell(tr("متابعة Plane", "Plane follow-up"), date, { state = null; date = it }, onBack) {
        Loaded(state) { d ->
            LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = PaddingValues(bottom = 120.dp)) {
                item { Text(tr("سجل التأخير", "Delay log"), style = MaterialTheme.typography.titleSmall, color = cs.onSurfaceVariant) }
                if (d.late.isEmpty()) item { GlassCard { Text(tr("لا تأخير مسجل.", "No delays logged."), color = cs.onSurfaceVariant) } }
                items(d.late, key = { "l" + it.id }) { l ->
                    Row(Modifier.fillMaxWidth().glass(rowShape).padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(l.text, style = MaterialTheme.typography.bodyMedium, color = cs.onSurface, modifier = Modifier.weight(1f))
                        if (l.minutes != null) Text("${l.minutes}′", style = MaterialTheme.typography.labelLarge, color = cs.error)
                    }
                }
                if (d.off.isNotEmpty()) {
                    item { Text(tr("معالجون في إجازة", "Therapists off"), style = MaterialTheme.typography.titleSmall, color = cs.onSurfaceVariant, modifier = Modifier.padding(top = Grid.gap)) }
                    items(d.off, key = { "o" + it.therapist }) { o ->
                        Row(Modifier.fillMaxWidth().glass(rowShape).padding(Grid.gap + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(o.therapist, style = MaterialTheme.typography.titleSmall, color = cs.onSurface, modifier = Modifier.weight(1f))
                            Text(tr("${o.count} جلسة تحتاج نقلاً", "${o.count} sessions to move"), style = MaterialTheme.typography.labelMedium, color = cs.error)
                        }
                    }
                }
                item { Text(tr("أوقات فارغة", "Free time"), style = MaterialTheme.typography.titleSmall, color = cs.onSurfaceVariant, modifier = Modifier.padding(top = Grid.gap)) }
                items(d.free.filter { it.gaps.isNotEmpty() }, key = { "f" + it.name }) { f ->
                    Column(Modifier.fillMaxWidth().glass(rowShape).padding(Grid.gap + 2.dp)) {
                        Text(f.name, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                        Text(f.gaps.joinToString(" ، ") { it.start + "–" + it.end }, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
fun HistoryScreen(repo: ManagerRepo, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var date by remember { mutableStateOf(LocalDate.now().toString()) }
    var state by remember { mutableStateOf<HubResult<HistoryData>?>(null) }
    LaunchedEffect(date) { while (true) { state = repo.get<HistoryData>("history", mapOf("date" to date)); delay(30_000) } }
    DayShell(tr("سجل اليوم", "Day journal"), date, { state = null; date = it }, onBack) {
        Loaded(state) { d ->
            LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Grid.unit), contentPadding = PaddingValues(bottom = 120.dp)) {
                if (d.events.isEmpty()) item { GlassCard { Text(tr("لا أحداث في هذا اليوم.", "Nothing recorded this day."), color = cs.onSurfaceVariant) } }
                items(d.events.size) { i ->
                    val e = d.events[i]
                    Row(Modifier.fillMaxWidth().glass(RoundedCornerShape(18.dp)).padding(Grid.gap), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(e.action, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                            Text(listOf(e.actor.orEmpty(), e.entity.orEmpty()).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                        }
                        Text(clock(e.ts), style = MaterialTheme.typography.labelSmall, color = cs.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
