@file:OptIn(ExperimentalMaterial3Api::class)

package com.hasn2mr.caredesk.therapist

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import android.view.HapticFeedbackConstants
import androidx.compose.material.icons.filled.NotificationsOff
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.ui.draw.alpha
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalDate
import java.time.format.TextStyle as DayStyle
import java.util.Locale
import kotlinx.coroutines.delay

@Composable
fun App(vm: AppVm) {
    CareTheme {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            when {
                vm.token == null -> LoginScreen(vm)
                vm.center == null -> CenterScreen(vm)
                else -> Box(Modifier.fillMaxSize()) {
                    HomeScreen(vm)
                    if (vm.sessionOpen) SessionScreen(vm)
                    if (vm.notifOpen) NotifScreen(vm)
                }
            }
            var intro by remember { mutableStateOf(!IntroGate.played) }
            if (intro) FolderIntro { IntroGate.played = true; intro = false }
        }
    }
}

// ---------------------------------------------------------------- sign-in
@Composable
fun LoginScreen(vm: AppVm) {
    var mail by remember { mutableStateOf(vm.email) }
    var pw by remember { mutableStateOf("") }
    var show by remember { mutableStateOf(false) }
    val ltr = TextStyle(textDirection = TextDirection.Ltr, textAlign = TextAlign.Start, fontSize = 17.sp)
    val go = { vm.login(mail, pw) }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                BrandMark(Modifier.size(64.dp))
                Column {
                    Text(T.app, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
                    Text(T.forTherapists, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            OutlinedTextField(
                value = mail, onValueChange = { mail = it }, label = { Text(T.email) }, singleLine = true, textStyle = ltr,
                modifier = Modifier.fillMaxWidth(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
            )
            OutlinedTextField(
                value = pw, onValueChange = { pw = it }, label = { Text(T.password) }, singleLine = true, textStyle = ltr,
                modifier = Modifier.fillMaxWidth(),
                visualTransformation = if (show) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Go),
                keyboardActions = KeyboardActions(onGo = { go() }),
                trailingIcon = {
                    IconButton(onClick = { show = !show }) {
                        Icon(if (show) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, if (show) T.hidePw else T.showPw)
                    }
                },
            )
            Text(vm.loginError, color = MaterialTheme.colorScheme.error, fontSize = 15.sp, modifier = Modifier.height(22.dp))
            Button(onClick = { go() }, enabled = !vm.loginBusy, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(12.dp)) {
                if (vm.loginBusy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                else Text(T.login, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun CenterScreen(vm: AppVm) {
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(T.pickCenter, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
        Gap(16)
        vm.centers.forEach { c ->
            OutlinedButton(onClick = { vm.pickCenter(c.id) }, modifier = Modifier.fillMaxWidth().height(56.dp).padding(vertical = 4.dp), shape = RoundedCornerShape(12.dp)) {
                Text(c.name, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
        }
        TextButton(onClick = { vm.signOut(false) }) { Text(T.logout) }
    }
}

// ---------------------------------------------------------------- main shell
@Composable
fun HomeScreen(vm: AppVm) {
    var settings by remember { mutableStateOf(false) }
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(vm.toast) { vm.toast?.let { snack.showSnackbar(it); vm.toast = null } }
    val waitingCount = vm.waiting?.let { it.others.size + if (it.next != null) 1 else 0 } ?: 0

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snack) },
        topBar = {
            Row(
                Modifier.fillMaxWidth().statusBarsPadding().padding(start = 16.dp, end = 8.dp, top = 10.dp, bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(Modifier.size(44.dp).clip(CircleShape).background(Brush.verticalGradient(listOf(Ink.Top, Ink.Bottom))), contentAlignment = Alignment.Center) {
                    Text(vm.name.trim().take(1), color = Ink.Silver, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                }
                Column(Modifier.weight(1f)) {
                    Text(vm.name, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp, maxLines = 1)
                    Text(vm.centerName(), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                }
                IconButton(onClick = { vm.reloadAll(true) }) { Icon(Icons.Filled.Refresh, T.refresh) }
                IconButton(onClick = { vm.openNotifications() }) {
                    BadgedBox(badge = { if (vm.unread > 0) Badge { Text(vm.unread.toString()) } }) { Icon(Icons.Filled.Notifications, T.notifTitle) }
                }
                IconButton(onClick = { settings = true }) { Icon(Icons.Filled.Settings, T.settings) }
            }
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(selected = vm.tab == 0, onClick = { vm.tab = 0 }, icon = { Icon(Icons.Filled.CalendarMonth, null) }, label = { Text(T.tabWeek) })
                NavigationBarItem(
                    selected = vm.tab == 1, onClick = { vm.tab = 1 }, label = { Text(T.tabNext) },
                    icon = { BadgedBox(badge = { if (waitingCount > 0) Badge { Text(waitingCount.toString()) } }) { Icon(Icons.Filled.Groups, null) } },
                )
                NavigationBarItem(selected = vm.tab == 2, onClick = { vm.tab = 2 }, icon = { Icon(Icons.Filled.CheckCircle, null) }, label = { Text(T.tabDone) })
            }
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            UpdateBanner(vm)
            if (vm.offline) OfflineBanner()
            LiveCard(vm)
            when (vm.tab) {
                0 -> WeekTab(vm)
                1 -> WaitingTab(vm)
                else -> DoneTab(vm)
            }
        }
    }
    if (settings) SettingsDialog(vm) { settings = false }
}

@Composable
private fun Stamp(vm: AppVm) {
    if (vm.updatedAt > 0) Text(
        T.lastUpdate + " " + clock(vm.updatedAt), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
    )
}

// ---------------------------------------------------------------- tab: week
@Composable
fun WeekTab(vm: AppVm) {
    val w = vm.week
    if (w == null) { Skeleton(); return }
    val days = remember(w.from) { (0..6).map { LocalDate.parse(w.from).plusDays(it.toLong()).toString() } }
    val todayStr = vm.today?.date ?: days[0]
    val sel = vm.day?.takeIf { it in days } ?: (if (todayStr in days) todayStr else days[0])
    val list = w.sessions.filter { it.date == sel }
    Column(Modifier.fillMaxSize()) {
        Stamp(vm)
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            days.forEach { d ->
                val on = d == sel
                val n = w.sessions.count { it.date == d }
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(12.dp))
                        .background(if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface)
                        .clickable { vm.day = d }.padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    val fg = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                    Text(if (d == todayStr) T.today else LocalDate.parse(d).dayOfWeek.getDisplayName(DayStyle.SHORT, Locale("ar")), fontSize = 12.sp, color = fg, maxLines = 1)
                    Text(LocalDate.parse(d).dayOfMonth.toString(), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = fg)
                    Text(if (n > 0) n.toString() else " ", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (on) fg else MaterialTheme.colorScheme.primary)
                }
            }
        }
        if (list.isEmpty()) EmptyState(Icons.Filled.CalendarMonth, T.noWeek)
        else LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list, key = { it.id }) { s ->
                val canOpen = s.date == todayStr && s.status != "attended"
                SessionRow(s, onClick = if (canOpen) ({ vm.openSession(s.id, false) }) else null)
            }
        }
    }
}

// ---------------------------------------------------------------- tab: waiting room
@Composable
fun WaitingTab(vm: AppVm) {
    val w = vm.waiting
    if (w == null) { Skeleton(); return }
    var showAll by remember { mutableStateOf(false) }
    val nx = w.next
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Stamp(vm) }
        if (w.running.isNotEmpty()) {
            item { Text(T.running, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp) }
            items(w.running, key = { "r" + it.id }) { s -> SessionRow(s, onClick = { vm.openSession(s.id, false) }) }
        }
        if (nx != null) {
            item {
                Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Box(Modifier.size(40.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) {
                                Text(nx.queue.toString(), color = MaterialTheme.colorScheme.onPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                            }
                            Text(T.next, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                            if (w.others.isNotEmpty()) TextButton(onClick = { showAll = true }) {
                                Icon(Icons.Filled.Groups, null, Modifier.size(20.dp)); Spacer(Modifier.width(6.dp)); Text(T.waitingList + " " + w.others.size)
                            }
                        }
                        Text(nx.patient, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (nx.detail.isNotBlank()) Text(nx.detail, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(String.format(Locale.US, T.waited, nx.waitMin), fontSize = 14.sp, fontWeight = FontWeight.Bold, color = LocalSemantic.current.warn)
                        }
                        BigButton(T.start, Icons.Filled.PlayArrow, MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.onPrimary) { vm.openSession(nx.id, true) }
                    }
                }
            }
        } else if (w.running.isEmpty()) {
            item { EmptyState(Icons.Filled.Groups, T.noNext, T.noNextHint) }
        }
        val t = vm.today
        if (t != null && t.sessions.isNotEmpty()) {
            item { Gap(4); Text(T.todayList, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp) }
            items(t.sessions, key = { "t" + it.id }) { s -> SessionRow(s, onClick = if (s.status != "attended") ({ vm.openSession(s.id, false) }) else null) }
        }
    }
    if (showAll) AlertDialog(
        onDismissRequest = { showAll = false },
        title = { Text(T.waitingList) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                (listOfNotNull(w.next) + w.others).forEach { s ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(s.queue.toString(), fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.primary)
                        Column(Modifier.weight(1f)) { Text(s.patient, fontWeight = FontWeight.Bold); Text(String.format(Locale.US, T.waited, s.waitMin), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        TextButton(onClick = { showAll = false; vm.openSession(s.id, false) }) { Text(T.open) }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { showAll = false }) { Text(T.close) } },
    )
}

// ---------------------------------------------------------------- tab: finished
@Composable
fun DoneTab(vm: AppVm) {
    val f = vm.finished
    if (f == null) { Skeleton(); return }
    if (f.sessions.isEmpty()) { EmptyState(Icons.Filled.CheckCircle, T.noDone); return }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Stamp(vm) }
        items(f.sessions, key = { it.id }) { s -> SessionRow(s, trailingTime = if (s.attendedAt > 0) clock(s.attendedAt) else s.time) }
    }
}

// ---------------------------------------------------------------- settings
@Composable
fun SettingsDialog(vm: AppVm, onClose: () -> Unit) {
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(T.settings) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.NotificationsActive, null)
                    Spacer(Modifier.width(10.dp))
                    Text(T.alertSetting, Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    Switch(checked = vm.alertOn, onCheckedChange = { vm.setAlert(it) })
                }
                Text(T.notifHint, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(onClick = { onClose(); vm.openNotifications() }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.Notifications, null); Spacer(Modifier.width(8.dp)); Text(T.goNotif)
                }
                OutlinedButton(onClick = { vm.checkUpdate(true) }, modifier = Modifier.fillMaxWidth(), enabled = !vm.upd.checking && vm.upd.percent < 0) {
                    Text(T.checkUpd + "  (" + T.versionLbl + " " + BuildConfig.VERSION_NAME + ")")
                }
                if (vm.centers.size > 1) OutlinedButton(onClick = { onClose(); vm.switchCenter() }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.SwapHoriz, null); Spacer(Modifier.width(8.dp)); Text(T.switchCenter)
                }
                OutlinedButton(onClick = { onClose(); vm.signOut(false) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.AutoMirrored.Filled.Logout, null); Spacer(Modifier.width(8.dp)); Text(T.logout)
                }
                Text(T.versionLbl + " " + BuildConfig.VERSION_NAME + "  |  " + vm.centerName() + " - " + vm.email, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text(T.close) } },
    )
}

// ---------------------------------------------------------------- full-screen session timer
@Composable
fun SessionScreen(vm: AppVm) {
    BackHandler { vm.closeSession() }
    val s = vm.session
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        if (s == null) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        else SessionBody(vm, s)
    }
}

@Composable
private fun SessionBody(vm: AppVm, s: SessionDetail) {
    val ctx = LocalContext.current
    val view = LocalView.current
    var now by remember { mutableLongStateOf(vm.nowMs()) }
    var down by remember { mutableStateOf(true) }
    var ring by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var edit by remember { mutableStateOf(false) }
    val hx = { k: Haptics.Kind -> Haptics.play(ctx, k) }
    LaunchedEffect(Unit) { while (true) { now = vm.nowMs(); ring = TimerService.ringing; delay(250) } }
    LaunchedEffect(s.id) { while (true) { delay(20_000); vm.syncSession() } }
    DisposableEffect(vm.keepAwake) { view.keepScreenOn = vm.keepAwake; onDispose { view.keepScreenOn = false } }

    val sem = LocalSemantic.current
    val planned = s.plannedSec
    val elapsed = if (s.running) TimerMath.elapsedSec(s.timerStart, now) else 0L
    val left = planned - elapsed
    val over = s.running && left < 0
    val phase = if (s.running) TimerMath.phase(left, planned) else 0
    // the last ten seconds tick under the finger, like a watch
    LaunchedEffect(left / 1) { if (s.running && left in 1..10 && vm.vibrate) view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) }

    val text = when {
        s.finished -> TimerMath.mmss(0)
        !s.running -> TimerMath.mmss(planned)
        !down -> TimerMath.mmss(elapsed)
        over -> "+" + TimerMath.mmss(-left)
        else -> TimerMath.mmss(left)
    }
    val label = when {
        !s.running || s.finished -> if (s.finished) T.ended else T.planned
        !down -> T.elapsed
        over -> T.over
        else -> T.remaining
    }
    val ringColor = when {
        s.finished -> sem.ok
        !s.running -> MaterialTheme.colorScheme.outline
        phase == 2 -> MaterialTheme.colorScheme.error
        phase == 1 -> sem.warn
        else -> MaterialTheme.colorScheme.primary
    }
    val rawFrac = when {
        s.finished -> 1f
        !s.running -> 1f
        over -> 1f
        down -> TimerMath.fraction(left, planned)
        else -> 1f - TimerMath.fraction(left, planned)
    }
    val frac by animateFloatAsState(rawFrac, tween(300), label = "ringFrac")
    val textColor = when { phase == 2 -> MaterialTheme.colorScheme.error; !s.running -> MaterialTheme.colorScheme.onSurfaceVariant; phase == 1 -> sem.warn; else -> MaterialTheme.colorScheme.onBackground }

    Column(Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            IconButton(onClick = { hx(Haptics.Kind.TICK); vm.closeSession() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, T.back) }
            Spacer(Modifier.weight(1f))
            Text(T.planned + " " + (planned / 60) + " د", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            StatusPill(s.status)
        }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(s.patient, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center, maxLines = 2)
            if (s.detail.isNotBlank()) Text(s.detail, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
        }
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            val side = minOf(maxWidth, maxHeight).coerceAtMost(340.dp)
            TimerRing(frac, ringColor, over, Modifier.size(side)) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.clip(RoundedCornerShape(24.dp)).clickable(enabled = s.running) { hx(Haptics.Kind.TICK); down = !down }.padding(16.dp)) {
                    Text(
                        text, fontSize = 62.sp, fontWeight = FontWeight.ExtraBold, color = textColor,
                        style = TextStyle(fontFeatureSettings = "tnum", fontSize = 62.sp, fontWeight = FontWeight.ExtraBold, color = textColor),
                    )
                    Text(label, fontSize = 15.sp, color = if (phase == 2) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                    if (s.running) Text(T.tapToSwitch, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp).widthIn(max = 160.dp).alpha(0.8f))
                }
            }
        }
        if (s.finished) {
            EmptyState(Icons.Filled.CheckCircle, T.ended + if (s.attendedAt > 0) " " + T.at + " " + clock(s.attendedAt) else "")
        } else {
            if (s.running) BigButton(T.finish, Icons.Filled.Stop, MaterialTheme.colorScheme.error, MaterialTheme.colorScheme.onError, !vm.sessionBusy) { hx(Haptics.Kind.CLICK); confirm = true }
            else BigButton(T.start, Icons.Filled.PlayArrow, MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.onPrimary, !vm.sessionBusy) { hx(Haptics.Kind.HEAVY); vm.act("start", 0) }
            if (ring) BigButton(T.stopAlarm, Icons.Filled.NotificationsOff, sem.warn, Color.White) { hx(Haptics.Kind.CLICK); vm.stopAlarm(); ring = false }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Square("+5 " + T.minutes, Icons.Filled.Add, s.running, Modifier.weight(1f)) { hx(Haptics.Kind.CLICK); vm.act("add", 5) }
                Square("-5 " + T.minutes, Icons.Filled.Remove, s.running, Modifier.weight(1f)) { hx(Haptics.Kind.CLICK); vm.act("add", -5) }
                Square(T.editTime, Icons.Filled.Schedule, s.running, Modifier.weight(1f)) { hx(Haptics.Kind.TICK); edit = true }
                Square(T.reset, Icons.Filled.Replay, s.running, Modifier.weight(1f)) { hx(Haptics.Kind.CLICK); vm.act("reset", 0) }
            }
            Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (vm.alertOn) Icons.Filled.NotificationsActive else Icons.Filled.NotificationsOff, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.width(8.dp))
                Text(if (vm.alertOn) T.alertOn else T.alertOff, Modifier.weight(1f), fontSize = 14.sp)
                Switch(checked = vm.alertOn, onCheckedChange = { hx(Haptics.Kind.TICK); vm.setAlert(it) })
            }
        }
    }

    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text(T.finishQ) }, text = { Text(T.finishQ2) },
        confirmButton = { TextButton(onClick = { confirm = false; hx(Haptics.Kind.DONE); vm.act("finish", 0) }) { Text(T.yesFinish, color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold) } },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text(T.back) } },
    )
    if (edit) {
        var v by remember { mutableStateOf((planned / 60).toString()) }
        AlertDialog(
            onDismissRequest = { edit = false },
            title = { Text(T.editTime) },
            text = {
                OutlinedTextField(
                    value = v, onValueChange = { v = it.filter { c -> c.isDigit() }.take(3) }, label = { Text(T.durMin) }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    textStyle = TextStyle(fontSize = 28.sp, textAlign = TextAlign.Center),
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    val m = v.toIntOrNull()
                    if (m != null && m in 1..240) {
                        val d = (m - (planned / 60).toInt()).coerceIn(-60, 120)
                        edit = false
                        if (d != 0) { hx(Haptics.Kind.CLICK); vm.act("add", d) }
                    }
                }) { Text(T.saveDur, fontWeight = FontWeight.Bold) }
            },
            dismissButton = { TextButton(onClick = { edit = false }) { Text(T.back) } },
        )
    }
}

@Composable
private fun Square(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, enabled: Boolean, modifier: Modifier, onClick: () -> Unit) {
    androidx.compose.material3.FilledTonalButton(
        onClick = onClick, enabled = enabled, modifier = modifier.height(72.dp), shape = RoundedCornerShape(18.dp),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(2.dp),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(icon, null, Modifier.size(22.dp))
            Text(label, fontSize = 11.sp, textAlign = TextAlign.Center, maxLines = 1)
        }
    }
}
