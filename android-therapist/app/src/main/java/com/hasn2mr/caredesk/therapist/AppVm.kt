package com.hasn2mr.caredesk.therapist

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

    var token by mutableStateOf(store.token); private set
    var name by mutableStateOf(store.name); private set
    var email by mutableStateOf(store.email); private set
    var centers by mutableStateOf(store.centers); private set
    var center by mutableStateOf(store.center); private set

    var week by mutableStateOf<WeekData?>(null); private set
    var today by mutableStateOf<TodayData?>(null); private set
    var waiting by mutableStateOf<WaitingData?>(null); private set
    var finished by mutableStateOf<FinishedData?>(null); private set
    var updatedAt by mutableStateOf(0L); private set
    var offline by mutableStateOf(false); private set

    var tab by mutableIntStateOf(1)
    var day by mutableStateOf<String?>(null)
    var toast by mutableStateOf<String?>(null)
    var alertOn by mutableStateOf(store.alertOn); private set

    // ---- device settings (kept in the phone, never sent anywhere) ----
    var vibrate by mutableStateOf(store.vibrate); private set
    var vibStrength by mutableIntStateOf(store.vibStrength); private set
    var ringtone by mutableStateOf(store.ringtone); private set
    var warn5 by mutableStateOf(store.warn5); private set
    var warn1 by mutableStateOf(store.warn1); private set
    var persistent by mutableStateOf(store.persistent); private set
    var keepAwake by mutableStateOf(store.keepAwake); private set
    var notifOpen by mutableStateOf(false)
    var unread by mutableIntStateOf(0); private set
    var log by mutableStateOf<List<NotifItem>>(emptyList()); private set

    var loginBusy by mutableStateOf(false); private set
    var loginError by mutableStateOf(""); private set

    var sessionOpen by mutableStateOf(false); private set
    var session by mutableStateOf<SessionDetail?>(null); private set
    var sessionBusy by mutableStateOf(false); private set

    var foreground = false
    private var skew = 0L

    init {
        center?.let { loadCache(it) }
        viewModelScope.launch {
            if (token != null) refreshMe()
            while (true) {
                delay(60_000) // the whole app refreshes once a minute while it is open
                if (foreground && token != null && center != null) reloadAll(false)
            }
        }
    }

    /** The clinic's clock, so the timer reads the same here as on the secretary's screen. */
    fun nowMs(): Long = System.currentTimeMillis() + skew
    fun centerName(): String = centers.firstOrNull { it.id == center }?.name ?: ""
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

    fun onResume() { refreshLog(); checkUpdate(); val t = token; val c = center; if (t != null && c != null) { reloadAll(false); Push.sync(ctx, t, c) } }

    // ---- sign-in ----
    fun login(mail: String, password: String) {
        if (mail.isBlank() || password.isBlank()) { loginError = T.enterBoth; return }
        loginBusy = true; loginError = ""
        viewModelScope.launch {
            try {
                val j = Api.login(mail.trim().lowercase(), password)
                saveSession(j.optString("token"), j.optString("name"), j.optString("email", mail), Parse.centers(j.optJSONArray("centers")))
                autoPickCenter()
            } catch (e: OfflineException) {
                loginError = T.offlineMsg
            } catch (e: ApiException) {
                loginError = e.message?.takeIf { it != "error" } ?: T.badLogin
            } catch (e: Exception) {
                loginError = T.badLogin
            }
            loginBusy = false
        }
    }

    private fun saveSession(t: String, n: String, e: String, cs: List<Center>) {
        store.token = t; store.name = n; store.email = e; store.centers = cs
        token = t; name = n; email = e; centers = cs
    }

    private fun autoPickCenter() {
        if (centers.size == 1) pickCenter(centers[0].id)
        else if (center != null && centers.none { it.id == center }) { store.center = null; center = null }
    }

    private suspend fun refreshMe() {
        val t = token ?: return
        try {
            val j = Api.me(t)
            if (!j.optBoolean("offline")) {
                saveSession(j.optString("token").ifBlank { t }, j.optString("name", name), j.optString("email", email), Parse.centers(j.optJSONArray("centers")))
                if (center != null && centers.none { it.id == center }) { store.center = null; center = null }
                autoPickCenter()
            }
            if (center != null) reloadAll(false)
        } catch (e: AuthException) { signOut(true) } catch (e: Exception) { if (center != null) reloadAll(false) }
    }

    fun pickCenter(id: String) {
        store.center = id; center = id
        week = null; today = null; waiting = null; finished = null
        loadCache(id); reloadAll(false)
        token?.let { Push.sync(ctx, it, id) }
    }

    fun switchCenter() { store.center = null; center = null; closeSessionQuiet() }

    fun signOut(expired: Boolean) {
        TimerService.stop(ctx)
        Notify.waiting(ctx, null, 0)
        val t0 = token; val c0 = center; if (!expired && t0 != null && c0 != null) Push.unregister(t0, c0)
        store.signOut()
        token = null; center = null; centers = emptyList(); name = ""; email = ""
        week = null; today = null; waiting = null; finished = null; closeSessionQuiet()
        loginError = if (expired) T.signedOut else ""
    }

    fun setAlert(on: Boolean) { alertOn = on; store.alertOn = on; if (!on) TimerService.stopAlarm(ctx) }
    fun putVibrate(on: Boolean) { vibrate = on; store.vibrate = on }
    fun putVibStrength(v: Int) { vibStrength = v; store.vibStrength = v }
    fun putRingtone(uri: String?) { ringtone = uri; store.ringtone = uri }
    fun putWarn5(on: Boolean) { warn5 = on; store.warn5 = on }
    fun putWarn1(on: Boolean) { warn1 = on; store.warn1 = on }
    fun putKeepAwake(on: Boolean) { keepAwake = on; store.keepAwake = on }
    fun putPersistent(on: Boolean) {
        persistent = on; store.persistent = on
        val w = waiting
        Notify.waiting(ctx, if (on) w?.next else null, w?.others?.size ?: 0)
    }

    /** The notification list (and the red dot on the bell) is read from the phone's own log. */
    fun refreshLog() { log = store.log(); unread = log.count { it.ms > store.logSeen } }
    fun openNotifications() { refreshLog(); notifOpen = true; store.logSeen = System.currentTimeMillis(); unread = 0 }
    fun clearLog() { store.clearLog(); refreshLog() }

    // ---- data ----
    private fun loadCache(c: String) {
        store.cache(c, "week")?.let { week = Parse.week(it) }
        store.cache(c, "today")?.let { today = Parse.today(it) }
        store.cache(c, "waiting")?.let { waiting = Parse.waiting(it) }
        store.cache(c, "finished")?.let { finished = Parse.finished(it) }
    }

    private suspend fun fetch(key: String, cmd: String): JSONObject? {
        val t = token ?: return null; val c = center ?: return null
        return try {
            val d = Api.cmd(t, c, cmd)
            offline = false
            if (d.optLong("now") > 0) skew = d.optLong("now") - System.currentTimeMillis()
            store.putCache(c, key, d); d
        } catch (e: AuthException) { signOut(true); null }
        catch (e: OfflineException) { offline = true; null }
        catch (e: Exception) { null }
    }

    fun reloadAll(manual: Boolean) {
        viewModelScope.launch {
            val jobs = listOf(
                async { fetch("week", "thWeek")?.let { week = Parse.week(it) } },
                async { fetch("today", "thToday")?.let { today = Parse.today(it) } },
                async { fetch("waiting", "thWaiting")?.let { onWaiting(Parse.waiting(it)) } },
                async { fetch("finished", "thFinished")?.let { finished = Parse.finished(it) } },
            )
            jobs.awaitAll()
            if (!offline) updatedAt = System.currentTimeMillis()
            if (manual) toast = if (offline) T.offlineMsg else T.updated
        }
    }

    private fun onWaiting(w: WaitingData) {
        val before = waiting
        if (before != null) {
            val known = (listOfNotNull(before.next) + before.others).map { it.id }.toSet()
            (listOfNotNull(w.next) + w.others).filter { it.id !in known }.forEach { Notify.arrival(ctx, it.patient, it.id) }
        }
        waiting = w
        Notify.waiting(ctx, w.next, w.others.size)
        refreshLog()
        // a session already running (started here earlier, or from the clinic PC) keeps its lock-screen countdown
        val r = w.running.firstOrNull { it.timerStart > 0 }
        if (r != null && TimerService.activeId != r.id && foreground) {
            val end = TimerMath.endAtMs(r.timerStart, TimerMath.plannedSec(r.timerMin, 0))
            TimerService.start(ctx, r.id, r.patient, r.timerStart, end, alertOn)
        }
    }

    // ---- one session ----
    fun openSession(id: Long, autoStart: Boolean) {
        sessionOpen = true; session = null
        viewModelScope.launch {
            val s = loadSession(id)
            if (s == null) { sessionOpen = false; toast = T.bad; return@launch }
            session = s; syncService(s)
            if (autoStart && !s.running && !s.finished) act("start", 0)
        }
    }

    private suspend fun loadSession(id: Long): SessionDetail? {
        val t = token ?: return null; val c = center ?: return null
        return try {
            val d = Api.cmd(t, c, "thSession", JSONObject().put("id", id))
            if (d.optLong("now") > 0) skew = d.optLong("now") - System.currentTimeMillis()
            offline = false; Parse.detail(d)
        } catch (e: AuthException) { signOut(true); null }
        catch (e: OfflineException) { offline = true; null }
        catch (e: Exception) { null }
    }

    fun syncSession() {
        val cur = session ?: return
        viewModelScope.launch {
            val s = loadSession(cur.id) ?: return@launch
            if (s != session) { session = s; syncService(s) }
        }
    }

    fun act(action: String, minutes: Int) {
        val cur = session ?: return
        val t = token ?: return; val c = center ?: return
        if (sessionBusy) return
        sessionBusy = true
        viewModelScope.launch {
            try {
                val args = JSONObject().put("id", cur.id).put("action", action)
                if (minutes != 0) args.put("minutes", minutes)
                val d = Api.cmd(t, c, "thAct", args)
                if (d.optLong("now") > 0) skew = d.optLong("now") - System.currentTimeMillis()
                offline = false
                val next = cur.copy(status = d.optString("status", cur.status), timerStart = d.optLong("timerStart"), timerMin = d.optInt("timerMin"))
                val after = if (action == "finish") next.copy(attendedAt = nowMs()) else next
                session = after
                if (action == "finish") TimerService.stop(ctx) else syncService(after)
            } catch (e: AuthException) { signOut(true) }
            catch (e: OfflineException) { offline = true; toast = T.offlineMsg }
            catch (e: Exception) { toast = T.bad }
            sessionBusy = false
        }
    }

    private fun syncService(s: SessionDetail) {
        if (s.running) {
            TimerService.start(ctx, s.id, s.patient, s.timerStart, TimerMath.endAtMs(s.timerStart, s.plannedSec), alertOn)
        } else if (TimerService.activeId == s.id) TimerService.stop(ctx)
    }

    fun stopAlarm() = TimerService.stopAlarm(ctx)

    fun closeSession() {
        closeSessionQuiet()
        reloadAll(false)
    }

    private fun closeSessionQuiet() { sessionOpen = false; session = null }
}
