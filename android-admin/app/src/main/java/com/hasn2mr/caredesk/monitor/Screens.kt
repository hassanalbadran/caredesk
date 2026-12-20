@file:OptIn(ExperimentalMaterial3Api::class)

package com.hasn2mr.caredesk.monitor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Headset
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.SyncProblem
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import java.util.Locale

@Composable
fun App(vm: AppVm) {
    CareTheme {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            when {
                vm.key == null -> LoginScreen(vm)
                vm.center == null -> CenterScreen(vm)
                else -> HomeScreen(vm)
            }
        }
    }
}

@Composable
fun LoginScreen(vm: AppVm) {
    var em by remember { mutableStateOf("") }
    var k by remember { mutableStateOf("") }
    var show by remember { mutableStateOf(false) }
    val ltr = TextStyle(textDirection = TextDirection.Ltr, textAlign = TextAlign.Start, fontSize = 17.sp)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Surface(Modifier.size(44.dp), shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.primary) {
                    Icon(Icons.Filled.Dashboard, null, Modifier.padding(10.dp), tint = MaterialTheme.colorScheme.onPrimary)
                }
                Text(T.app, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
            }
            OutlinedTextField(
                value = em, onValueChange = { em = it }, label = { Text(T.email) }, singleLine = true, textStyle = ltr, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
            )
            OutlinedTextField(
                value = k, onValueChange = { k = it }, label = { Text(T.code) }, singleLine = true, textStyle = ltr, modifier = Modifier.fillMaxWidth(),
                supportingText = { Text(T.keyHint) },
                visualTransformation = if (show) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Go),
                keyboardActions = KeyboardActions(onGo = { vm.login(em, k) }),
                trailingIcon = { IconButton(onClick = { show = !show }) { Icon(if (show) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, if (show) T.hideKey else T.showKey) } },
            )
            Text(vm.loginError, color = MaterialTheme.colorScheme.error, fontSize = 15.sp, modifier = Modifier.height(22.dp))
            Button(onClick = { vm.login(em, k) }, enabled = !vm.loginBusy, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(12.dp)) {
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
            OutlinedButton(onClick = { vm.pick(c.id) }, modifier = Modifier.fillMaxWidth().height(56.dp).padding(vertical = 4.dp), shape = RoundedCornerShape(12.dp)) {
                Text(c.name, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
        }
        TextButton(onClick = { vm.signOut(false) }) { Text(T.logout) }
    }
}

@Composable
fun HomeScreen(vm: AppVm) {
    var settings by remember { mutableStateOf(false) }
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(vm.toast) { vm.toast?.let { snack.showSnackbar(it); vm.toast = null } }
    val clashes = vm.conflicts?.size ?: 0
    val cc = vm.cc?.size ?: 0
    val waiting = vm.live?.counts?.waiting ?: 0
    val sem = LocalSemantic.current
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snack) },
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(vm.centerName(), fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                        val p = vm.pc
                        Text(
                            if (p == null) "" else if (p.online) T.pcOnline + (if (p.version.isNotBlank()) " - " + p.version else "") else T.pcOffline,
                            fontSize = 12.sp, color = if (p?.online == true) sem.ok else sem.warn, maxLines = 1,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { vm.refresh(true) }) { Icon(Icons.Filled.Refresh, T.refresh) }
                    IconButton(onClick = { settings = true }) { Icon(Icons.Filled.Settings, T.settings) }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = vm.tab == 0, onClick = { vm.tab = 0 }, label = { Text(T.tabLive) },
                    icon = { BadgedBox(badge = { if (waiting > 0) Badge { Text(waiting.toString()) } }) { Icon(Icons.Filled.Groups, null) } },
                )
                NavigationBarItem(
                    selected = vm.tab == 1, onClick = { vm.tab = 1 }, label = { Text(T.tabClash) },
                    icon = { BadgedBox(badge = { if (clashes > 0) Badge(containerColor = MaterialTheme.colorScheme.error) { Text(clashes.toString()) } }) { Icon(Icons.Filled.SyncProblem, null) } },
                )
                NavigationBarItem(
                    selected = vm.tab == 2, onClick = { vm.tab = 2 }, label = { Text(T.tabCc) },
                    icon = { BadgedBox(badge = { if (cc > 0) Badge { Text(cc.toString()) } }) { Icon(Icons.Filled.Headset, null) } },
                )
                NavigationBarItem(selected = vm.tab == 3, onClick = { vm.tab = 3 }, icon = { Icon(Icons.Filled.Bolt, null) }, label = { Text(T.tabTools) })
            }
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            UpdateBanner(vm)
            if (vm.offline) Banner(T.offlineMsg)
            else if (vm.pc?.online == false) Banner(T.pcOffline)
            when (vm.tab) {
                0 -> LiveTab(vm)
                1 -> ClashTab(vm)
                2 -> CcTab(vm)
                else -> ToolsTab(vm)
            }
        }
    }
    if (settings) SettingsDialog(vm) { settings = false }
}

@Composable
private fun Stamp(vm: AppVm) {
    if (vm.updatedAt > 0) Text(
        T.lastUpdate + " " + clock(vm.updatedAt), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = 4.dp),
    )
}

@Composable
fun LiveTab(vm: AppVm) {
    val l = vm.live
    if (l == null) { Skeleton(); return }
    val sem = LocalSemantic.current
    val c = l.counts
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Row(Modifier.fillMaxWidth()) { Text(T.sessions + " " + l.date, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, modifier = Modifier.weight(1f)); Stamp(vm) } }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Stat(T.waiting, c.waiting, sem.warn, Modifier.weight(1f)); Stat(T.running, c.running, MaterialTheme.colorScheme.primary, Modifier.weight(1f)); Stat(T.done, c.done, sem.ok, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Stat(T.late, c.late, MaterialTheme.colorScheme.error, Modifier.weight(1f)); Stat(T.booked, c.booked, MaterialTheme.colorScheme.onSurface, Modifier.weight(1f)); Stat(T.totalLbl, c.total, MaterialTheme.colorScheme.onSurface, Modifier.weight(1f))
                }
            }
        }
        if (l.waiting.isNotEmpty()) {
            item { SectionTitle(T.waitingList, l.waiting.size) }
            items(l.waiting, key = { "w" + it.id }) { r -> SessionLine(r.time, r.patient, r.detail, String.format(Locale.US, T.waited, r.waitMin), if (r.waitMin >= 15) MaterialTheme.colorScheme.error else sem.warn) }
        }
        if (l.running.isNotEmpty()) {
            item { SectionTitle(T.runningList, l.running.size) }
            items(l.running, key = { "r" + it.id }) { r ->
                val left = r.leftSec
                SessionLine(r.time, r.patient, r.detail, if (left == null) null else if (left >= 0) String.format(Locale.US, T.left, mmss(left)) else String.format(Locale.US, T.over, mmss(left)), if (left != null && left < 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
            }
        }
        if (l.late.isNotEmpty()) {
            item { SectionTitle(T.lateList, l.late.size) }
            items(l.late, key = { "l" + it.id }) { r -> SessionLine(r.time, r.patient, r.detail) }
        }
        if (l.therapists.isNotEmpty()) { item { SectionTitle(T.therapists) }; items(l.therapists, key = { "t" + it.name }) { LoadLine(it) } }
        if (l.devices.isNotEmpty()) { item { SectionTitle(T.devices) }; items(l.devices, key = { "d" + it.name }) { LoadLine(it) } }
        if (c.total == 0) item { EmptyState(Icons.Filled.CheckCircle, T.noneNow) }
    }
}

@Composable
fun ClashTab(vm: AppVm) {
    val list = vm.conflicts
    if (list == null) { Skeleton(); return }
    var ask by remember { mutableStateOf<Conflict?>(null) }
    if (list.isEmpty()) { EmptyState(Icons.Filled.CheckCircle, T.noClash, T.noClashHint); return }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(list, key = { it.kind + it.a.id + "-" + it.b.id }) { c ->
            Card {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        when (c.kind) { "device" -> T.clashDevice; "therapist" -> T.clashTherapist; else -> T.clashPatient } + (if (c.name.isNotBlank()) ": " + c.name else ""),
                        fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.error,
                    )
                    Text(c.date, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    listOf(c.a, c.b).forEach { m -> Text(m.time + " - " + m.end + "   " + m.patient + (if (m.device.isNotBlank()) "  (" + m.device + ")" else ""), fontSize = 15.sp) }
                    Button(onClick = { ask = c }, enabled = vm.fixing == null, modifier = Modifier.fillMaxWidth().height(48.dp), shape = RoundedCornerShape(12.dp)) {
                        if (vm.fixing == c.b.id) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary) else Text(T.fix, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
    ask?.let { c ->
        AlertDialog(
            onDismissRequest = { ask = null },
            title = { Text(String.format(Locale.US, T.fixQ, c.b.patient)) }, text = { Text(T.fixQ2) },
            confirmButton = { TextButton(onClick = { ask = null; vm.fix(c) }) { Text(T.yes, fontWeight = FontWeight.Bold) } },
            dismissButton = { TextButton(onClick = { ask = null }) { Text(T.back) } },
        )
    }
}

@Composable
fun CcTab(vm: AppVm) {
    val list = vm.cc
    if (list == null) { Skeleton(); return }
    if (list.isEmpty()) { EmptyState(Icons.Filled.Headset, T.noCc, T.noCcHint); return }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(list, key = { it.id }) { r ->
            val miss = r.missing.joinToString(" - ") { when (it) { "doctor" -> T.mDoctor; "age" -> T.mAge; "address" -> T.mAddress; else -> it } }
            Card {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(r.patient, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Text(r.date + "   " + (r.doctor.ifBlank { T.noDoctor }) + (if (r.phone.isNotBlank()) "   " + r.phone else ""), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (miss.isNotBlank()) Text(T.missingLabel + ": " + miss, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = LocalSemantic.current.warn)
                }
            }
        }
    }
}

@Composable
fun ToolsTab(vm: AppVm) {
    var msg by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ToolCard(Icons.Filled.Send, T.notifyTitle, T.notifyHint, !vm.busy) { msg = true }
        ToolCard(Icons.Filled.Backup, T.backup, T.backupHint, !vm.busy) { vm.backup() }
        ToolCard(Icons.Filled.Wifi, T.ping, if (vm.clinicName.isBlank()) T.clinic else T.clinic + ": " + vm.clinicName, !vm.busy) { vm.ping() }
    }
    if (msg) {
        var title by remember { mutableStateOf("") }
        var body by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { msg = false },
            title = { Text(T.notifyTitle) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(title, { title = it.take(80) }, label = { Text(T.title) }, singleLine = true)
                    OutlinedTextField(body, { body = it.take(300) }, label = { Text(T.body) }, minLines = 3)
                }
            },
            confirmButton = { TextButton(enabled = title.isNotBlank(), onClick = { msg = false; vm.notifyClinic(title.trim(), body.trim()) }) { Text(T.send, fontWeight = FontWeight.Bold) } },
            dismissButton = { TextButton(onClick = { msg = false }) { Text(T.back) } },
        )
    }
}

@Composable
private fun ToolCard(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, hint: String, enabled: Boolean, onClick: () -> Unit) {
    OutlinedButton(onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth().height(76.dp), shape = RoundedCornerShape(14.dp)) {
        Icon(icon, null, Modifier.size(26.dp))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) { Text(title, fontWeight = FontWeight.Bold, fontSize = 17.sp); Text(hint, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
fun SettingsDialog(vm: AppVm, onClose: () -> Unit) {
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(T.settings) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(T.alertsSetting, Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    Switch(checked = vm.alertsOn, onCheckedChange = { vm.setAlerts(it) })
                }
                Text(T.alertsHint, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(onClick = { vm.checkUpdate(true) }, modifier = Modifier.fillMaxWidth(), enabled = !vm.upd.checking && vm.upd.percent < 0) {
                    Text(T.checkUpd + "  (" + T.versionLbl + " " + BuildConfig.VERSION_NAME + ")")
                }
                if (vm.centers.size > 1) OutlinedButton(onClick = { onClose(); vm.switchCenter() }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.SwapHoriz, null); Spacer(Modifier.width(8.dp)); Text(T.switchCenter)
                }
                OutlinedButton(onClick = { onClose(); vm.signOut(false) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.AutoMirrored.Filled.Logout, null); Spacer(Modifier.width(8.dp)); Text(T.logout)
                }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text(T.close) } },
    )
}
