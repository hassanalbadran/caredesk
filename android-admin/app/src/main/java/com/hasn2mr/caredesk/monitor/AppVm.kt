package com.hasn2mr.caredesk.monitor

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

class AppVm(app: Application) : AndroidViewModel(app) {
    private val ctx = app.applicationContext
    private val store = Store(ctx)

    var key by mutableStateOf(store.key); private set
    var centers by mutableStateOf<List<Center>>(emptyList()); private set
    var center by mutableStateOf(store.center); private set

    var live by mutableStateOf<Live?>(null); private set
    var conflicts by mutableStateOf<List<Conflict>?>(null); private set
    var cc by mutableStateOf<List<CcItem>?>(null); private set
    var pc by mutableStateOf<PcStatus?>(null); private set
    var clinicName by mutableStateOf(""); private set
    var offline by mutableStateOf(false); private set
    var updatedAt by mutableStateOf(0L); private set

    var tab by mutableIntStateOf(0)
    var toast by mutableStateOf<String?>(null)
    var alertsOn by mutableStateOf(store.alerts); private set
    var loginBusy by mutableStateOf(false); private set
    var loginError by mutableStateOf(""); private set
    var fixing by mutableStateOf<Long?>(null); private set
    var busy by mutableStateOf(false); private set

    var foreground = false
    private var knownClash: Set<String>? = null
    private val waitNotified = mutableSetOf<Long>()

    init {
        viewModelScope.launch {
            if (key != null) { loadCenters(); if (center != null) reload(false) }
            while (true) {
                delay(30_000)
                if (foreground && key != null && center != null) reload(false)
            }
        }
    }

    fun centerName(): String = centers.firstOrNull { it.id == center }?.name ?: center ?: ""
    // ---- self-update (GitHub releases); at most one automatic check every 6 hours, the download starts by itself, Android asks to confirm the install ----
    val upd = UpdateUi()
    fun checkUpdate(manual: Boolean = false) {
        if (upd.checking || upd.percent >= 0) return
        val now = System.currentTimeMillis()
        if (!manual && now - store.lastUpd < 6 * 3600_000L) return
        upd.checking = true; upd.failed = false
        viewModelScope.launch {
            try {
                val info = Updater.check(BuildConfig.VERSION_NAME)
                store.lastUpd = now; upd.info = info
                if (info == null) { upd.ready = null; if (manual) toast = T.upToDate }
                else {
                    upd.percent = 0
                    try { upd.ready = Updater.download(ctx, info) { p -> upd.percent = p } } catch (e: Exception) { upd.failed = true }
                    upd.percent = -1
                }
            } catch (e: Exception) { if (manual) toast = T.updFail }
            upd.checking = false
        }
    }
    fun installUpdate() { val f = upd.ready; if (f != null) Updater.install(ctx, f) else checkUpdate(true) }

    fun onResume() { checkUpdate(); val k = key; if (k != null) Push.sync(ctx, k); if (k != null && center != null) viewModelScope.launch { reload(false) } }

    // ---- sign-in ----
    fun login(email: String, code: String) {
        val em = email.trim(); val v = code.trim()
        if (em.isEmpty() || v.isEmpty()) { loginError = T.enterKey; return }
        loginBusy = true; loginError = ""
        viewModelScope.launch {
            try {
                val tok = Api.login(em, v).optString("token")
                val cs = Parse.centers(Api.centers(tok))
                store.key = tok; store.email = em; key = tok; centers = cs
                Push.sync(ctx, tok)
                if (cs.size == 1) pick(cs[0].id) else if (center != null && cs.none { it.id == center }) { store.center = null; center = null }
            } catch (e: AuthException) { loginError = T.badKey }
            catch (e: ApiException) { loginError = if (e.code == "TOO_MANY") T.tooMany else T.bad }
            catch (e: OfflineException) { loginError = T.offlineMsg }
            catch (e: Exception) { loginError = T.bad }
            loginBusy = false
        }
    }

    private suspend fun loadCenters() {
        val k = key ?: return
        try { centers = Parse.centers(Api.centers(k)); if (centers.size == 1 && center == null) pick(centers[0].id) }
        catch (e: AuthException) { signOut(true) } catch (e: Exception) { }
    }

    fun pick(id: String) {
        store.center = id; center = id
        live = null; conflicts = null; cc = null; pc = null; knownClash = null; waitNotified.clear()
        viewModelScope.launch { reload(false) }
    }

    fun switchCenter() { store.center = null; center = null }

    fun signOut(expired: Boolean) {
        store.clear()
        key = null; center = null; centers = emptyList(); live = null; conflicts = null; cc = null; pc = null; knownClash = null
        loginError = if (expired) T.signedOut else ""
    }

    fun setAlerts(on: Boolean) { alertsOn = on; store.alerts = on }

    // ---- data ----
    private suspend fun <R> guarded(block: suspend () -> R): R? = try { block().also { offline = false } }
    catch (e: AuthException) { signOut(true); null }
    catch (e: OfflineException) { offline = true; null }
    catch (e: Exception) { null }

    fun refresh(manual: Boolean) { viewModelScope.launch { reload(manual) } }

    private suspend fun reload(manual: Boolean) {
        val k = key ?: return; val c = center ?: return
        kotlinx.coroutines.coroutineScope {
            listOf(
                async { guarded { Api.status(k, c) }?.let { pc = Parse.status(it) } },
                async { guarded { Api.cmd(k, c, "live") }?.let { live = Parse.live(it) } },
                async { guarded { Api.cmd(k, c, "conflicts") }?.let { onConflicts(Parse.conflicts(it)) } },
                async { guarded { Api.cmd(k, c, "ccnotes") }?.let { cc = Parse.cc(it) } },
            ).awaitAll()
        }
        if (!offline) updatedAt = System.currentTimeMillis()
        live?.let { l -> if (alertsOn && foreground) l.waiting.filter { it.waitMin >= 15 && waitNotified.add(it.id) }.forEach { Notify.alert(ctx, 3000 + (it.id % 1000).toInt(), T.waitNotifTitle, it.patient + " - " + String.format(java.util.Locale.US, T.waited, it.waitMin)) } }
        if (manual) toast = if (offline) T.offlineMsg else T.updated
    }

    private fun onConflicts(list: List<Conflict>) {
        val keys = list.map { "${it.kind}:${it.a.id}:${it.b.id}" }.toSet()
        val before = knownClash
        if (before != null && alertsOn && foreground) {
            val fresh = list.filter { "${it.kind}:${it.a.id}:${it.b.id}" !in before }
            if (fresh.isNotEmpty()) Notify.alert(ctx, 2001, T.clashNotifTitle, fresh.take(3).joinToString("\n") { it.date + " - " + it.a.patient + " / " + it.b.patient })
        }
        knownClash = keys; conflicts = list
    }

    // ---- actions ----
    fun fix(c: Conflict) {
        val k = key ?: return; val cn = center ?: return
        if (fixing != null) return
        fixing = c.b.id
        viewModelScope.launch {
            try {
                val d = Api.cmd(k, cn, "fixConflict", JSONObject().put("id", c.b.id))
                toast = if (d.has("ok") && !d.optBoolean("ok")) when (d.optString("error")) { "NO_SLOT" -> T.noSlot; "STILL_CLASHES" -> T.stillClash; else -> T.bad }
                else String.format(java.util.Locale.US, T.fixed, d.optString("time"))
                reload(false)
            } catch (e: AuthException) { signOut(true) }
            catch (e: OfflineException) { offline = true; toast = T.offlineMsg }
            catch (e: ApiException) { toast = when { e.code.contains("LOCKED") -> T.locked; e.code == "offline" -> T.pcOffline; e.code == "timeout" -> T.timeout; else -> T.bad } }
            catch (e: Exception) { toast = T.bad }
            fixing = null
        }
    }

    private fun run(okMsg: String?, block: suspend (String, String) -> JSONObject?) {
        val k = key ?: return; val cn = center ?: return
        if (busy) return
        busy = true
        viewModelScope.launch {
            try { val r = block(k, cn); toast = okMsg ?: r?.let { "${T.clinic}: ${it.optString("clinic")}  ${T.version}: ${it.optString("version")}" } }
            catch (e: AuthException) { signOut(true) }
            catch (e: OfflineException) { offline = true; toast = T.offlineMsg }
            catch (e: ApiException) { toast = when (e.code) { "offline" -> T.pcOffline; "timeout" -> T.timeout; else -> T.bad } }
            catch (e: Exception) { toast = T.bad }
            busy = false
        }
    }

    fun notifyClinic(title: String, body: String) = run(T.sent) { k, c -> Api.cmd(k, c, "notify", JSONObject().put("title", title).put("body", body)) }
    fun backup() = run(T.backupDone) { k, c -> Api.cmd(k, c, "backup") }
    fun ping() = run(null) { k, c -> Api.cmd(k, c, "ping").also { clinicName = it.optString("clinic") } }
}
