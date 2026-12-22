package com.hasn2mr.caredesk.therapist

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.NotificationsOff
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Vibration
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun toneTitle(ctx: Context, uri: String?): String {
    if (uri == null) return T.soundDefault
    if (uri.isEmpty()) return "صامت"
    return try { RingtoneManager.getRingtone(ctx, Uri.parse(uri))?.getTitle(ctx) ?: T.soundDefault } catch (_: Exception) { T.soundDefault }
}

private fun dayTime(ms: Long): String {
    val now = System.currentTimeMillis()
    val same = SimpleDateFormat("yyyyMMdd", Locale.US).let { it.format(Date(ms)) == it.format(Date(now)) }
    return if (same) clock(ms) else SimpleDateFormat("d/M  HH:mm", Locale.US).format(Date(ms))
}

/** Full-screen notifications panel: recent alerts on top, every sound / vibration / warning setting below. */
@Composable
fun NotifScreen(vm: AppVm) {
    val ctx = LocalContext.current
    BackHandler { vm.notifOpen = false }
    val hx = { k: Haptics.Kind -> Haptics.play(ctx, k) }
    var playing by remember { mutableStateOf<Ringtone?>(null) }
    DisposableEffect(Unit) { onDispose { playing?.stop() } }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) {
            val u: Uri? = if (Build.VERSION.SDK_INT >= 33) r.data?.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri::class.java)
            else @Suppress("DEPRECATION") r.data?.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
            vm.putRingtone(u?.toString() ?: "")
        }
    }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        LazyColumn(
            Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding(),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { hx(Haptics.Kind.TICK); vm.notifOpen = false }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, T.back) }
                    Text(T.notifTitle, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.weight(1f))
                }
            }

            // ---- recent
            item { Head(T.recent) { if (vm.log.isNotEmpty()) IconButton(onClick = { hx(Haptics.Kind.CLICK); vm.clearLog() }) { Icon(Icons.Filled.DeleteSweep, T.clearLog) } } }
            if (vm.log.isEmpty()) item {
                Card { EmptyState(Icons.Filled.Notifications, T.noNotif, T.noNotifHint) }
            } else items(vm.log, key = { it.ms.toString() + it.title }) { n ->
                Card {
                    Row(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                        Box(Modifier.size(36.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
                            Icon(Icons.Filled.NotificationsActive, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
                        }
                        Column(Modifier.weight(1f)) {
                            Text(n.title, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            if (n.text.isNotBlank()) Text(n.text, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(dayTime(n.ms), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            // ---- alarm
            item { Head(T.secAlarm) {} }
            item {
                Card {
                    Column {
                        Line(Icons.Filled.NotificationsActive, if (vm.alertOn) T.alertOn else T.alertOff, null) {
                            Switch(checked = vm.alertOn, onCheckedChange = { hx(Haptics.Kind.TICK); vm.setAlert(it) })
                        }
                        Divider()
                        Line(Icons.Filled.MusicNote, T.sound, toneTitle(ctx, vm.ringtone), onClick = {
                            hx(Haptics.Kind.TICK)
                            val i = Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
                                .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM or RingtoneManager.TYPE_NOTIFICATION)
                                .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                                .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, true)
                                .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, T.sound)
                            vm.ringtone?.takeIf { it.isNotEmpty() }?.let { i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(it)) }
                            try { picker.launch(i) } catch (_: Exception) {}
                        }) {
                            FilledTonalButton(onClick = {
                                hx(Haptics.Kind.CLICK)
                                playing?.stop()
                                val uri = vm.ringtone
                                if (uri != "") {
                                    val u = uri?.let { Uri.parse(it) } ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                                    playing = try {
                                        RingtoneManager.getRingtone(ctx, u)?.also {
                                            it.audioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
                                            it.play()
                                        }
                                    } catch (_: Exception) { null }
                                }
                                hx(Haptics.Kind.END)
                            }) { Icon(Icons.Filled.PlayArrow, null, Modifier.size(18.dp)); Spacer(Modifier.width(4.dp)); Text(T.testIt) }
                        }
                    }
                }
            }

            // ---- vibration
            item { Head(T.secVib) {} }
            item {
                Card {
                    Column {
                        Line(Icons.Filled.Vibration, T.vibOn, null) {
                            Switch(checked = vm.vibrate, onCheckedChange = { vm.putVibrate(it); if (it) hx(Haptics.Kind.CLICK) })
                        }
                        if (vm.vibrate) {
                            Divider()
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(T.vibStrength, fontSize = 14.sp)
                                val names = listOf(T.soft, T.normal, T.strong)
                                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                                    names.forEachIndexed { i, nm ->
                                        SegmentedButton(
                                            selected = vm.vibStrength == i + 1,
                                            onClick = { vm.putVibStrength(i + 1); hx(Haptics.Kind.HEAVY) },
                                            shape = SegmentedButtonDefaults.itemShape(i, names.size),
                                        ) { Text(nm) }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // ---- warnings
            item { Head(T.secWarn) {} }
            item {
                Card {
                    Column {
                        Line(Icons.Filled.NotificationsActive, T.warn5, null) { Switch(checked = vm.warn5, onCheckedChange = { hx(Haptics.Kind.TICK); vm.putWarn5(it) }) }
                        Divider()
                        Line(Icons.Filled.NotificationsActive, T.warn1, null) { Switch(checked = vm.warn1, onCheckedChange = { hx(Haptics.Kind.TICK); vm.putWarn1(it) }) }
                    }
                }
            }

            // ---- live / persistent
            item { Head(T.secLive) {} }
            item {
                Card {
                    Column {
                        Line(Icons.Filled.Notifications, T.persistent, T.persistentHint) { Switch(checked = vm.persistent, onCheckedChange = { hx(Haptics.Kind.TICK); vm.putPersistent(it) }) }
                        Divider()
                        Line(Icons.Filled.Settings, T.keepAwake, null) { Switch(checked = vm.keepAwake, onCheckedChange = { hx(Haptics.Kind.TICK); vm.putKeepAwake(it) }) }
                        Divider()
                        Text(T.liveHint, Modifier.padding(14.dp), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            // ---- system
            item { Head(T.secSystem) {} }
            item {
                Card {
                    Column {
                        Line(Icons.Filled.NotificationsOff, T.sysNotif, null, onClick = {
                            hx(Haptics.Kind.TICK)
                            ctx.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        }) {}
                        Divider()
                        val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
                        val ignoring = pm.isIgnoringBatteryOptimizations(ctx.packageName)
                        Line(Icons.Filled.BatteryChargingFull, T.battery, if (ignoring) "مفعّل" else T.batteryHint, onClick = {
                            hx(Haptics.Kind.TICK)
                            val i = if (ignoring) Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                            else Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.packageName))
                            try { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) {}
                        }) {}
                    }
                }
            }
        }
    }
}

@Composable
private fun Head(text: String, trailing: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(top = 10.dp, start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(text, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.weight(1f))
        trailing()
    }
}

@Composable
private fun Card(content: @Composable () -> Unit) {
    Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surface, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) { content() }
}

@Composable
private fun Divider() {
    androidx.compose.material3.HorizontalDivider(Modifier.padding(horizontal = 14.dp), color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
private fun Line(icon: ImageVector, title: String, sub: String?, onClick: (() -> Unit)? = null, trailing: @Composable () -> Unit) {
    Row(
        Modifier.fillMaxWidth().let { if (onClick != null) it.clickable(onClick = onClick) else it }.padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(icon, null, Modifier.size(22.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 15.sp)
            if (sub != null) Text(sub, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        trailing()
    }
}
