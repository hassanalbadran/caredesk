package com.hasn2mr.caredesk.admin.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hasn2mr.caredesk.admin.ui.common.GlassCard
import com.hasn2mr.caredesk.admin.ui.common.Header
import com.hasn2mr.caredesk.admin.ui.common.Lavender
import com.hasn2mr.caredesk.admin.ui.common.tr
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.Sage
import com.hasn2mr.caredesk.admin.ui.theme.pressable
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter

@Composable
fun MonthScreen(vm: ManagerViewModel, onOpenDay: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val ui by vm.ui.collectAsStateWithLifecycle()
    val locale = LocalConfiguration.current.locales[0]
    val ym = runCatching { YearMonth.parse(ui.ym) }.getOrDefault(YearMonth.now())
    val counts = ui.month?.days?.associate { it.date to it.n } ?: emptyMap()
    val first = ym.atDay(1); val lead = (first.dayOfWeek.value + 1) % 7
    val sel = ui.date
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(tr("التقويم", "Calendar"), ym.format(DateTimeFormatter.ofPattern("MMMM yyyy", locale)), trailing = {
            IconButton({ vm.month(ym.minusMonths(1).toString()) }) { Icon(Icons.AutoMirrored.Outlined.KeyboardArrowLeft, null) }
            IconButton({ vm.month(ym.plusMonths(1).toString()) }) { Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null) }
        })
        GlassCard {
            val cells = List(lead) { null } + (1..ym.lengthOfMonth()).map { it }
            cells.chunked(7).forEach { week ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Grid.unit)) {
                    for (i in 0..6) {
                        val day = week.getOrNull(i)
                        if (day == null) Box(Modifier.weight(1f).aspectRatio(1f)) else {
                            val iso = ym.atDay(day).toString(); val n = counts[iso] ?: 0
                            val bg = when { n == 0 -> cs.onSurface.copy(alpha = 0.06f); n < 4 -> Sage.copy(alpha = 0.45f); n < 8 -> Color(0xFFE0B84F); else -> Lavender }
                            val on = iso == sel
                            Box(
                                Modifier.weight(1f).aspectRatio(1f).clip(CircleShape).background(if (on) cs.onSurface else bg).pressable { vm.select(iso); onOpenDay() },
                                contentAlignment = Alignment.Center,
                            ) { Text(day.toString(), style = MaterialTheme.typography.labelLarge, color = if (on) cs.background else if (n >= 4) Color(0xFF1B1500) else cs.onSurface) }
                        }
                    }
                }
            }
        }
        val dayN = counts[sel] ?: 0
        GlassCard {
            Text(LocalDate.parse(sel).format(DateTimeFormatter.ofPattern("EEEE d MMMM", locale)), style = MaterialTheme.typography.titleMedium, color = cs.onSurface)
            Text(tr("$dayN جلسة", "$dayN sessions"), style = MaterialTheme.typography.bodyMedium, color = cs.onSurfaceVariant)
        }
        Box(Modifier.padding(bottom = 120.dp))
    }
}
