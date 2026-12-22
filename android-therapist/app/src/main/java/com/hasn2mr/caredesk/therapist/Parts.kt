package com.hasn2mr.caredesk.therapist

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.TextButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material.icons.filled.Download
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.material.icons.filled.ChevronLeft
import kotlinx.coroutines.delay
import kotlin.math.cos
import kotlin.math.sin
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

fun clock(ms: Long): String = SimpleDateFormat("HH:mm", Locale.US).format(Date(ms))

@Composable
fun StatusPill(status: String) {
    val sem = LocalSemantic.current
    val (label, color) = when (status) {
        "arrived" -> T.arrived to sem.warn
        "in_session" -> T.inSession to MaterialTheme.colorScheme.primary
        "attended" -> T.attended to sem.ok
        "booked" -> T.booked to MaterialTheme.colorScheme.onSurfaceVariant
        else -> status to MaterialTheme.colorScheme.onSurfaceVariant
    }
    Text(
        label, color = color, fontSize = 13.sp, fontWeight = FontWeight.Bold,
        modifier = Modifier.clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant).padding(horizontal = 10.dp, vertical = 3.dp),
    )
}

@Composable
fun SessionRow(s: Session, trailingTime: String? = null, onClick: (() -> Unit)? = null) {
    val shape = RoundedCornerShape(18.dp)
    val sem = LocalSemantic.current
    val bar = when (s.status) {
        "arrived" -> sem.warn
        "in_session" -> MaterialTheme.colorScheme.primary
        "attended" -> sem.ok
        else -> MaterialTheme.colorScheme.outline
    }
    Surface(
        modifier = Modifier.fillMaxWidth().clip(shape).then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        shape = shape, color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
    ) {
        Row(Modifier.height(IntrinsicSize.Min), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.width(5.dp).fillMaxHeight().background(bar))
            Row(
                Modifier.weight(1f).heightIn(min = 68.dp).padding(horizontal = 12.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    trailingTime ?: s.time, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center,
                    modifier = Modifier.width(62.dp).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(vertical = 8.dp),
                )
                Column(Modifier.weight(1f)) {
                    Text(s.patient, fontWeight = FontWeight.Bold, fontSize = 17.sp, maxLines = 1)
                    if (s.detail.isNotBlank()) Text(s.detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                }
                StatusPill(s.status)
            }
        }
    }
}

@Composable
fun EmptyState(icon: ImageVector, title: String, hint: String? = null) {
    Column(Modifier.fillMaxWidth().padding(vertical = 56.dp, horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(icon, null, Modifier.size(44.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(title, fontWeight = FontWeight.Bold, fontSize = 17.sp, textAlign = TextAlign.Center)
        if (hint != null) Text(hint, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, textAlign = TextAlign.Center)
    }
}

/** Placeholder rows in the shape of the list, shown until the first data arrives (never a spinner over the page). */
@Composable
fun Skeleton() {
    val a = rememberInfiniteTransition(label = "sk").animateFloat(0.45f, 1f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "a")
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        repeat(4) { Box(Modifier.fillMaxWidth().height(64.dp).alpha(a.value).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) }
    }
}

@Composable
fun OfflineBanner() {
    Row(
        Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(Icons.Filled.WifiOff, null, Modifier.size(18.dp), tint = LocalSemantic.current.warn)
        Text(T.offlineMsg, fontSize = 14.sp)
    }
}

@Composable
fun Gap(h: Int) = Spacer(Modifier.height(h.dp))

@Composable
fun BigButton(label: String, icon: ImageVector, container: Color, content: Color, enabled: Boolean = true, onClick: () -> Unit) {
    androidx.compose.material3.Button(
        onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth().height(64.dp), shape = RoundedCornerShape(14.dp),
        colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = container, contentColor = content),
    ) {
        Icon(icon, null, Modifier.size(26.dp)); Spacer(Modifier.width(10.dp)); Text(label, fontSize = 20.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun UpdateBanner(vm: AppVm) {
    val u = vm.upd
    val info = u.info ?: return
    Row(
        Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.primaryContainer).padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(Icons.Filled.Download, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
        Column(Modifier.weight(1f)) {
            Text(T.updTitle + " " + info.version, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
            when {
                u.percent >= 0 -> {
                    Text(T.updDownloading + " " + u.percent + "%", fontSize = 12.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    LinearProgressIndicator(progress = { u.percent / 100f }, modifier = Modifier.fillMaxWidth().padding(top = 4.dp))
                }
                u.ready != null -> Text(T.updReady, fontSize = 12.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                u.failed -> Text(T.updFailed, fontSize = 12.sp, color = MaterialTheme.colorScheme.error)
            }
        }
        if (u.percent < 0) TextButton(onClick = { vm.installUpdate() }) { Text(if (u.ready != null) T.updInstall else T.updRetry, fontWeight = FontWeight.Bold) }
    }
}

/** The running session, always one tap away from any tab: patient, live countdown and a thin progress line. */
@Composable
fun LiveCard(vm: AppVm) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(1000) } }
    val id = TimerService.activeId
    if (id == -1L || vm.sessionOpen) return
    val left = (TimerService.activeEnd - now) / 1000
    val over = left < 0
    val shape = RoundedCornerShape(22.dp)
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp).clip(shape)
            .background(Brush.verticalGradient(listOf(Ink.Top, Ink.Bottom))).clickable { vm.openSession(id, false) }.padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(if (over) Color(0xFFE88A8A) else Color(0xFF86D0AE)))
                    Text(if (over) T.over else T.liveNow, fontSize = 12.sp, color = Ink.SilverDim)
                }
                Text(TimerService.activePatient, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = Color.White, maxLines = 1)
            }
            Text(
                (if (over) "+" else "") + TimerMath.mmss(kotlin.math.abs(left)), fontSize = 30.sp, fontWeight = FontWeight.ExtraBold,
                color = if (over) Color(0xFFE88A8A) else Ink.Silver, style = androidx.compose.ui.text.TextStyle(fontFeatureSettings = "tnum"),
            )
            Icon(Icons.Filled.ChevronLeft, null, tint = Ink.SilverDim)
        }
        val total = (TimerService.activeEnd - TimerService.activeStart).coerceAtLeast(1L)
        val frac = ((now - TimerService.activeStart).toFloat() / total).coerceIn(0f, 1f)
        LinearProgressIndicator(
            progress = { frac }, modifier = Modifier.fillMaxWidth().height(4.dp).clip(CircleShape),
            color = if (over) Color(0xFFE88A8A) else Color(0xFF86D0AE), trackColor = Color(0x33FFFFFF),
        )
    }
}

/** Ring with 60 ticks; the arc drains (or fills) with the session and changes colour at 5 minutes and when time is over. */
@Composable
fun TimerRing(fraction: Float, color: Color, glow: Boolean, modifier: Modifier, content: @Composable BoxScope.() -> Unit) {
    val track = MaterialTheme.colorScheme.outline
    val tick = MaterialTheme.colorScheme.onSurfaceVariant
    Box(modifier, contentAlignment = Alignment.Center) {
        if (glow) OverGlow(color)
        Canvas(Modifier.fillMaxSize()) {
            val sw = size.minDimension * 0.065f
            val d = size.minDimension - sw
            val tl = Offset((size.width - d) / 2f, (size.height - d) / 2f)
            drawArc(track, 0f, 360f, false, tl, Size(d, d), style = Stroke(sw, cap = StrokeCap.Round))
            if (fraction > 0.001f) drawArc(color, -90f, 360f * fraction, false, tl, Size(d, d), style = Stroke(sw, cap = StrokeCap.Round))
            val inner = d / 2f - sw / 2f - 10.dp.toPx()
            for (i in 0 until 60) {
                val long = i % 5 == 0
                val a = Math.toRadians(i * 6.0 - 90.0)
                val len = (if (long) 10.dp else 5.dp).toPx()
                val c = center
                drawLine(
                    tick.copy(alpha = if (long) 0.7f else 0.35f),
                    Offset(c.x + inner * cos(a).toFloat(), c.y + inner * sin(a).toFloat()),
                    Offset(c.x + (inner - len) * cos(a).toFloat(), c.y + (inner - len) * sin(a).toFloat()),
                    strokeWidth = (if (long) 2.dp else 1.dp).toPx(), cap = StrokeCap.Round,
                )
            }
        }
        content()
    }
}

/** Soft red halo that breathes while the session is over time (a live signal, so it is allowed to loop). */
@Composable
private fun OverGlow(color: Color) {
    val a = rememberInfiniteTransition(label = "glow").animateFloat(0.10f, 0.40f, infiniteRepeatable(tween(1000), RepeatMode.Reverse), label = "ga")
    Canvas(Modifier.fillMaxSize()) {
        val sw = size.minDimension * 0.065f
        drawCircle(color.copy(alpha = a.value), radius = size.minDimension / 2f - sw / 2f, style = Stroke(sw * 2.2f))
    }
}
