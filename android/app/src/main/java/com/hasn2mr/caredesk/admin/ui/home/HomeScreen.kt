package com.hasn2mr.caredesk.admin.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hasn2mr.caredesk.admin.data.SessionRow
import com.hasn2mr.caredesk.admin.ui.common.GlassCard
import com.hasn2mr.caredesk.admin.ui.common.Header
import com.hasn2mr.caredesk.admin.ui.common.Pill
import com.hasn2mr.caredesk.admin.ui.common.statusColor
import com.hasn2mr.caredesk.admin.ui.common.statusLabel
import com.hasn2mr.caredesk.admin.ui.common.tr
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.Sage
import com.hasn2mr.caredesk.admin.ui.theme.enter
import com.hasn2mr.caredesk.admin.ui.theme.glass
import com.hasn2mr.caredesk.admin.ui.theme.pressable
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle

private fun isLate(s: SessionRow, date: String, now: Long): Boolean {
    if (s.status != "booked" || date != LocalDate.now().toString() || now == 0L) return false
    val t = runCatching { LocalTime.parse(s.time) }.getOrNull() ?: return false
    return Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalTime().isAfter(t.plusMinutes(10))
}

@Composable
fun HomeScreen(vm: ManagerViewModel, onOpenPatient: (Long) -> Unit, onOpenDay: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val ui by vm.ui.collectAsStateWithLifecycle()
    val locale = LocalConfiguration.current.locales[0]
    val date = runCatching { LocalDate.parse(ui.date) }.getOrDefault(LocalDate.now())
    var filter by remember { mutableStateOf(0) } // 0 all · 1 arrived · 2 late
    val day = ui.day
    val rows = (day?.sessions ?: emptyList()).filter { s ->
        val late = isLate(s, ui.date, day?.now ?: 0)
        when (filter) { 1 -> s.status != "booked"; 2 -> late; else -> true }
    }
    val lateCount = day?.sessions?.count { isLate(it, ui.date, day.now) } ?: 0

    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(
            tr("صباح الخير", "Good day"),
            date.dayOfWeek.getDisplayName(TextStyle.FULL, locale) + " " + date.format(DateTimeFormatter.ofPattern("d MMMM", locale)),
        )
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Grid.unit)) {
            Pill(tr("الكل", "All"), filter == 0, { filter = 0 }, day?.counts?.total ?: 0)
            Pill(tr("حضروا", "Arrived"), filter == 1, { filter = 1 }, day?.counts?.arrived ?: 0)
            Pill(tr("متأخر", "Late"), filter == 2, { filter = 2 }, lateCount, tint = androidx.compose.ui.graphics.Color(0xFFE0B84F))
        }
        WeekStrip(date, onPick = { vm.select(it.toString()) })
        when {
            ui.loading -> Text("…", color = cs.onSurfaceVariant)
            ui.error.isNotEmpty() && day == null -> GlassCard { Text(errText(ui.error), color = cs.onSurfaceVariant) }
            rows.isEmpty() -> GlassCard { Text(tr("لا جلسات", "No sessions"), color = cs.onSurfaceVariant) }
            else -> LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(0.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 120.dp)) {
                items(rows, key = { it.id }) { s -> TimelineRow(s, isLate(s, ui.date, day?.now ?: 0)) { onOpenPatient(s.patientId) } }
            }
        }
    }
}

@Composable
fun errText(code: String): String = when (code) {
    "NO_HUB" -> tr("رابط الخادم غير مضبوط في هذه النسخة.", "The server link is not set in this build.")
    "NO_CENTER" -> tr("حسابك غير مُسنَد لمركز بعد.", "Your account is not assigned to a centre yet.")
    "OFFLINE" -> tr("لا يوجد اتصال.", "No connection.")
    "offline", "503" -> tr("جهاز المركز مطفأ حالياً.", "The centre's PC is off right now.")
    else -> tr("تعذّر التحميل", "Could not load") + " ($code)"
}

@Composable
private fun WeekStrip(date: LocalDate, onPick: (LocalDate) -> Unit) {
    val cs = MaterialTheme.colorScheme
    val locale = LocalConfiguration.current.locales[0]
    val start = date.minusDays(((date.dayOfWeek.value + 1) % 7).toLong()) // week starts on Saturday
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Grid.unit)) {
        for (i in 0..6) {
            val d = start.plusDays(i.toLong()); val on = d == date
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(18.dp)).background(if (on) cs.primary else cs.onSurface.copy(alpha = 0.07f)).pressable { onPick(d) }.padding(vertical = Grid.unit),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(d.dayOfWeek.getDisplayName(TextStyle.NARROW, locale), style = MaterialTheme.typography.labelSmall, color = if (on) cs.onPrimary else cs.onSurfaceVariant)
                Text(d.dayOfMonth.toString(), style = MaterialTheme.typography.titleMedium, color = if (on) cs.onPrimary else cs.onSurface)
            }
        }
    }
}

@Composable
private fun TimelineRow(s: SessionRow, late: Boolean, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val accent = statusColor(s.status, late, cs.primary, Sage)
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).enter(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(s.time, style = MaterialTheme.typography.labelLarge, color = cs.onSurfaceVariant, modifier = Modifier.width(48.dp).padding(top = 18.dp))
        Box(Modifier.width(14.dp).fillMaxHeight().drawBehind {
            drawLine(cs.onSurface.copy(alpha = 0.12f), Offset(size.width / 2, 0f), Offset(size.width / 2, size.height), 2.dp.toPx())
            drawCircle(accent, 6.dp.toPx(), Offset(size.width / 2, 24.dp.toPx()))
        })
        Box(Modifier.weight(1f).padding(bottom = 10.dp)) {
            Row(Modifier.fillMaxWidth().glass(RoundedCornerShape(20.dp)).pressable(onClick), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.width(4.dp).height(56.dp).background(accent, RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp)))
                Column(Modifier.weight(1f).padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(s.patient, style = MaterialTheme.typography.titleSmall, color = cs.onSurface)
                    Text(listOfNotNull(s.type, s.device, s.therapist).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                }
                Text(statusLabel(s.status, late), style = MaterialTheme.typography.labelSmall, color = cs.onSurface,
                    modifier = Modifier.padding(end = 12.dp).clip(RoundedCornerShape(12.dp)).background(accent.copy(alpha = 0.28f)).padding(horizontal = 10.dp, vertical = 3.dp))
            }
        }
    }
}
