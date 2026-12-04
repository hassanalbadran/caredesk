package com.hasn2mr.caredesk.admin.ui.common

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.enter
import com.hasn2mr.caredesk.admin.ui.theme.glass
import com.hasn2mr.caredesk.admin.ui.theme.pressable

/** Arabic/English text picker (the app ships both; the system or the Settings choice decides). */
@Composable fun tr(ar: String, en: String): String = if (LocalConfiguration.current.locales[0].language == "ar") ar else en

val Lavender = Color(0xFFA99BDB)

@Composable
fun Header(title: String, sub: String = "", onBack: (() -> Unit)? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val cs = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().padding(top = Grid.unit), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Grid.unit)) {
        if (onBack != null) IconButton(onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, null) }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.headlineMedium, color = cs.onBackground)
            if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
        }
        trailing()
    }
}

@Composable
fun GlassCard(modifier: Modifier = Modifier, index: Int = 0, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().enter(index).glass().padding(Grid.gap + 4.dp), verticalArrangement = Arrangement.spacedBy(Grid.unit), content = content)
}

/** Filter/segment pill with an optional count badge. */
@Composable
fun Pill(text: String, on: Boolean, onClick: () -> Unit, count: Int? = null, tint: Color? = null) {
    val cs = MaterialTheme.colorScheme
    val bg = if (on) (tint ?: cs.primary) else cs.onSurface.copy(alpha = 0.07f)
    val fg = if (on) cs.onPrimary else cs.onSurface
    Row(Modifier.clip(RoundedCornerShape(22.dp)).background(bg).pressable(onClick).padding(start = 14.dp, end = if (count != null) 6.dp else 14.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text, style = MaterialTheme.typography.labelLarge, color = fg)
        if (count != null) Text(count.toString(), style = MaterialTheme.typography.labelMedium, color = if (on) bg else cs.onSurface, textAlign = TextAlign.Center,
            modifier = Modifier.size(26.dp).clip(CircleShape).background(if (on) fg else cs.background.copy(alpha = 0.6f)).padding(top = 3.dp))
    }
}

fun statusColor(status: String, late: Boolean, primary: Color, sage: Color): Color = when {
    late -> Color(0xFFE0B84F)
    status == "arrived" -> sage
    status == "in_session" -> primary
    status == "attended" -> primary.copy(alpha = 0.55f)
    else -> Lavender
}

@Composable
fun statusLabel(status: String, late: Boolean): String = when {
    late -> tr("متأخر", "Late")
    status == "arrived" -> tr("وصل", "Arrived")
    status == "in_session" -> tr("قيد الجلسة", "In session")
    status == "attended" -> tr("مكتملة", "Done")
    status == "missed" -> tr("غاب", "Missed")
    else -> tr("بانتظار", "Waiting")
}
