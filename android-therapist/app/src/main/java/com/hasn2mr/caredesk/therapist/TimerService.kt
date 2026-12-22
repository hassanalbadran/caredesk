package com.hasn2mr.caredesk.therapist

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.hasn2mr.caredesk.therapist.Notify.promote
import java.util.Locale

/**
 * Keeps one visible notification with a live countdown and a progress bar while a session runs (so the time is on the lock screen,
 * in the status bar on Android 16+, and the app is not killed). Warns 5 and 1 minute before the end, then rings and buzzes until the therapist stops it.
 */
class TimerService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var ringtone: Ringtone? = null
    private var wake: PowerManager.WakeLock? = null
    private var patient = ""
    private var startAt = 0L
    private var endAt = 0L
    private var alertOn = true
    private var over = false
    private var overShown = false
    private var hint = ""

    private val endCheck = Runnable { onEnd() }
    private val warn5 = Runnable { warn(5) }
    private val warn1 = Runnable { warn(1) }
    private val refresh = object : Runnable {
        override fun run() {
            if (activeId == -1L) return
            notifyNow()
            handler.postDelayed(this, 15_000)
        }
    }
    private val ringTick = object : Runnable {
        override fun run() {
            if (!ringing) return
            try { ringtone?.let { if (!it.isPlaying) it.play() } } catch (_: Exception) { }
            Haptics.play(this@TimerService, Haptics.Kind.END)
            handler.postDelayed(this, 3000)
        }
    }
    private val autoQuiet = Runnable { stopRing(); notifyNow() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_ALARM -> { stopRing(); notifyNow(); return START_NOT_STICKY }
            ACTION_STOP -> { quit(); return START_NOT_STICKY }
            ACTION_START -> {
                stopRing()
                clearTimers()
                patient = intent.getStringExtra(EXTRA_PATIENT) ?: ""
                endAt = intent.getLongExtra(EXTRA_END, 0L)
                startAt = intent.getLongExtra(EXTRA_START, 0L).takeIf { it in 1 until endAt } ?: (endAt - 30 * 60_000L)
                alertOn = intent.getBooleanExtra(EXTRA_ALERT, true)
                val now = System.currentTimeMillis()
                over = endAt <= now; overShown = over; hint = ""
                activePatient = patient; activeEnd = endAt; activeStart = startAt
                ServiceCompat.startForeground(
                    this, NOTIF_ID, build(),
                    if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0,
                )
                holdWake(maxOf(endAt - now, 0L) + 3 * 60_000L)
                val left = endAt - now
                if (left > 0) {
                    handler.postDelayed(endCheck, left)
                    val st = Store(this)
                    if (st.warn5 && left > 5 * 60_000L) handler.postDelayed(warn5, left - 5 * 60_000L)
                    if (st.warn1 && left > 60_000L && endAt - startAt > 2 * 60_000L) handler.postDelayed(warn1, left - 60_000L)
                }
                handler.postDelayed(refresh, 15_000)
                return START_NOT_STICKY
            }
        }
        stopSelf()
        return START_NOT_STICKY
    }

    private fun clearTimers() {
        handler.removeCallbacks(endCheck); handler.removeCallbacks(warn5); handler.removeCallbacks(warn1); handler.removeCallbacks(refresh)
    }

    private fun holdWake(ms: Long) {
        try {
            wake?.let { if (it.isHeld) it.release() }
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "caredesk:session").also { it.acquire(ms.coerceIn(60_000L, 4 * 3600_000L)) }
        } catch (_: Exception) { }
    }

    private fun warn(m: Int) {
        hint = if (m == 1) T.warnOne else String.format(Locale.US, T.warnLeft, m)
        Haptics.play(this, Haptics.Kind.WARN)
        notifyNow()
    }

    private fun onEnd() {
        over = true
        hint = ""
        notifyNow()
        overShown = true
        if (!alertOn) { Haptics.play(this, Haptics.Kind.DONE); return }
        try {
            val chosen = Store(this).ringtone?.let { Uri.parse(it) }
            val uri = chosen ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            ringtone = RingtoneManager.getRingtone(this, uri)?.also {
                it.audioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
            }
        } catch (_: Exception) { ringtone = null }
        ringing = true
        handler.post(ringTick)
        handler.postDelayed(autoQuiet, 90_000) // never ring forever if the phone is left alone
        notifyNow()
    }

    private fun stopRing() {
        ringing = false
        handler.removeCallbacks(ringTick)
        handler.removeCallbacks(autoQuiet)
        try { ringtone?.stop() } catch (_: Exception) { }
    }

    private fun quit() {
        stopRing()
        clearTimers()
        activeId = -1L; activeEnd = 0L; activePatient = ""
        try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) { }
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun notifyNow() {
        try { getSystemService(android.app.NotificationManager::class.java).notify(NOTIF_ID, build()) } catch (_: Exception) { }
    }

    private fun build(): Notification {
        val now = System.currentTimeMillis()
        val total = (endAt - startAt).coerceAtLeast(1L)
        val prog = ((now - startAt) * 1000L / total).toInt().coerceIn(0, 1000)
        val text = when {
            over -> T.over
            hint.isNotEmpty() -> hint
            else -> T.timerRunning
        }
        val b = NotificationCompat.Builder(this, if (over) Notify.CH_END else Notify.CH_TIMER)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle(patient)
            .setContentText(text)
            .setSubText(T.sessionLbl)
            .setColor(if (over) 0xFFB84A4A.toInt() else 0xFF235347.toInt())
            .setOngoing(true)
            .setOnlyAlertOnce(overShown)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(Notify.openApp(this))
            .setProgress(1000, prog, false)
            .setUsesChronometer(true)
            .setWhen(endAt)
            .setShowWhen(true)
            .setChronometerCountDown(!over)
            .promote(if (over) T.endedShort else null)
        if (ringing) {
            val stop = PendingIntent.getService(
                this, 1, Intent(this, TimerService::class.java).setAction(ACTION_STOP_ALARM),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            b.addAction(0, getString(R.string.stop_alarm), stop)
        }
        return b.build()
    }

    override fun onDestroy() {
        stopRing()
        handler.removeCallbacksAndMessages(null)
        try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) { }
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "start"
        const val ACTION_STOP = "stop"
        const val ACTION_STOP_ALARM = "stop_alarm"
        private const val EXTRA_PATIENT = "p"
        private const val EXTRA_END = "e"
        private const val EXTRA_START = "s"
        private const val EXTRA_ALERT = "a"
        private const val NOTIF_ID = 1001

        @Volatile var ringing = false
        @Volatile var activeId = -1L
        @Volatile var activeEnd = 0L
        @Volatile var activeStart = 0L
        @Volatile var activePatient = ""

        fun start(ctx: Context, id: Long, patient: String, startMs: Long, endAtMs: Long, alert: Boolean) {
            activeId = id; activeEnd = endAtMs; activeStart = startMs; activePatient = patient
            ContextCompat.startForegroundService(
                ctx,
                Intent(ctx, TimerService::class.java).setAction(ACTION_START)
                    .putExtra(EXTRA_PATIENT, patient).putExtra(EXTRA_START, startMs).putExtra(EXTRA_END, endAtMs).putExtra(EXTRA_ALERT, alert),
            )
        }

        fun stopAlarm(ctx: Context) {
            ctx.startService(Intent(ctx, TimerService::class.java).setAction(ACTION_STOP_ALARM))
        }

        fun stop(ctx: Context) {
            if (activeId == -1L && !ringing) return
            ctx.startService(Intent(ctx, TimerService::class.java).setAction(ACTION_STOP))
        }
    }
}
