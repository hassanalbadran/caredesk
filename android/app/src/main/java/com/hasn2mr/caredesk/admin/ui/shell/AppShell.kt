package com.hasn2mr.caredesk.admin.ui.shell

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Cloud
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.hasn2mr.caredesk.admin.AppContainer
import com.hasn2mr.caredesk.admin.data.AccountsState
import com.hasn2mr.caredesk.admin.ui.common.GlassCard
import com.hasn2mr.caredesk.admin.ui.common.Header
import com.hasn2mr.caredesk.admin.ui.common.tr
import com.hasn2mr.caredesk.admin.ui.folders.ActivityScreen
import com.hasn2mr.caredesk.admin.ui.folders.DoctorsScreen
import com.hasn2mr.caredesk.admin.ui.folders.FoldersScreen
import com.hasn2mr.caredesk.admin.ui.folders.HistoryScreen
import com.hasn2mr.caredesk.admin.ui.folders.PlaneScreen
import com.hasn2mr.caredesk.admin.ui.folders.StaffScreen
import com.hasn2mr.caredesk.admin.ui.folders.PatientScreen
import com.hasn2mr.caredesk.admin.ui.folders.PatientsScreen
import com.hasn2mr.caredesk.admin.ui.folders.TeamScreen
import com.hasn2mr.caredesk.admin.ui.home.HomeScreen
import com.hasn2mr.caredesk.admin.ui.home.ManagerViewModel
import com.hasn2mr.caredesk.admin.ui.home.MonthScreen
import com.hasn2mr.caredesk.admin.ui.link.LinkScreen
import com.hasn2mr.caredesk.admin.ui.link.LinkViewModel
import com.hasn2mr.caredesk.admin.ui.settings.SettingsScreen
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.glass
import com.hasn2mr.caredesk.admin.ui.theme.pressable
import kotlinx.coroutines.launch

private data class Tab(val route: String, val icon: ImageVector)
private val tabs = listOf(Tab("home", Icons.Outlined.Home), Tab("month", Icons.Outlined.CalendarMonth), Tab("folders", Icons.Outlined.Folder), Tab("more", Icons.Outlined.MoreHoriz))

/** Floating glass nav over four top-level screens; detail screens slide over it. */
@Composable
fun AppShell(c: AppContainer, onAddAccount: () -> Unit) {
    val nav = rememberNavController()
    val vm: ManagerViewModel = viewModel(factory = ManagerViewModel.Factory(c))
    val route = nav.currentBackStackEntryAsState().value?.destination?.route
    Box(Modifier.fillMaxSize()) {
        NavHost(nav, startDestination = "home") {
            composable("home") { HomeScreen(vm, onOpenPatient = { nav.navigate("patient/$it") }, onOpenDay = { nav.navigate("home") }) }
            composable("month") { MonthScreen(vm, onOpenDay = { nav.navigate("home") { popUpTo("home") } }) }
            composable("folders") { FoldersScreen(onOpen = { nav.navigate(it) }) }
            composable("patients") { PatientsScreen(vm.repo, { nav.popBackStack() }, { nav.navigate("patient/$it") }) }
            composable("patient/{id}", listOf(navArgument("id") { type = NavType.LongType })) { e -> PatientScreen(vm.repo, e.arguments?.getLong("id") ?: 0, { nav.popBackStack() }) }
            composable("team") { TeamScreen(vm.repo) { nav.popBackStack() } }
            composable("activity") { ActivityScreen(vm.repo) { nav.popBackStack() } }
            composable("staff") { StaffScreen(vm.repo) { nav.popBackStack() } }
            composable("doctors") { DoctorsScreen(vm.repo) { nav.popBackStack() } }
            composable("plane") { PlaneScreen(vm.repo) { nav.popBackStack() } }
            composable("history") { HistoryScreen(vm.repo) { nav.popBackStack() } }
            composable("more") { MoreScreen(c, nav, onAddAccount) }
            composable("link") { LinkScreen(viewModel(factory = LinkViewModel.Factory(c)), onBack = { nav.popBackStack() }) }
            composable("settings") { SettingsScreen(c, onBack = { nav.popBackStack() }) }
        }
        if (route in tabs.map { it.route }) {
            Row(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(horizontal = Grid.screen, vertical = Grid.screen).fillMaxWidth().height(64.dp)
                .clip(RoundedCornerShape(32.dp)).background(Color(0xCC082421)).padding(horizontal = Grid.unit), horizontalArrangement = Arrangement.SpaceAround, verticalAlignment = Alignment.CenterVertically) {
                tabs.forEach { t ->
                    val on = t.route == route
                    Box(Modifier.size(48.dp).clip(CircleShape).background(if (on) Color(0xFFDAF1DE) else Color.Transparent).pressable {
                        nav.navigate(t.route) { popUpTo("home") { saveState = true }; launchSingleTop = true; restoreState = true }
                    }, contentAlignment = Alignment.Center) { Icon(t.icon, null, tint = if (on) Color(0xFF051F20) else Color(0xFFDAF1DE).copy(alpha = 0.7f)) }
                }
            }
        }
    }
}

@Composable
private fun MoreScreen(c: AppContainer, nav: NavHostController, onAddAccount: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val acc by c.accounts.state.collectAsStateWithLifecycle(AccountsState(false, emptyList(), null))
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Header(tr("المزيد", "More"), acc.active?.username.orEmpty())
        MoreRow(Icons.Outlined.Cloud, tr("ربط العيادات", "Clinic link")) { nav.navigate("link") }
        MoreRow(Icons.Outlined.Settings, tr("الإعدادات", "Settings")) { nav.navigate("settings") }
        GlassCard {
            Text(tr("الحسابات", "Accounts"), style = MaterialTheme.typography.titleSmall, color = cs.onSurfaceVariant)
            acc.accounts.forEach { a ->
                Row(Modifier.fillMaxWidth().pressable { scope.launch { c.accounts.setActive(a.id) } }, verticalAlignment = Alignment.CenterVertically) {
                    Text(a.username + if (a.id == acc.active?.id) "  ✓" else "", color = cs.onSurface, modifier = Modifier.weight(1f).padding(vertical = Grid.unit))
                    Text(tr("خروج", "Sign out"), color = cs.error, style = MaterialTheme.typography.labelLarge, modifier = Modifier.pressable { scope.launch { c.accounts.remove(a.id) } }.padding(Grid.unit))
                }
            }
            if (acc.accounts.size < 3) Text(tr("إضافة حساب", "Add account"), color = cs.primary, style = MaterialTheme.typography.labelLarge, modifier = Modifier.pressable(onAddAccount).padding(vertical = Grid.unit))
        }
        Box(Modifier.height(120.dp))
    }
}

@Composable
private fun MoreRow(icon: ImageVector, title: String, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().glass().pressable(onClick).padding(Grid.gap + 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Box(Modifier.size(40.dp).clip(RoundedCornerShape(14.dp)).background(cs.onSurface.copy(alpha = 0.07f)), contentAlignment = Alignment.Center) { Icon(icon, null, tint = cs.primary) }
        Text(title, style = MaterialTheme.typography.titleMedium, color = cs.onSurface)
    }
}
