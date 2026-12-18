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
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Keeps one visible notification with a live countdown while a session runs (so the time is on the lock screen
 * and the app is not killed), and rings when the time is up until the therapist stops it.
 */
class TimerService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var ringtone: Ringtone? = null
    private var patient = ""
    private var endAt = 0L
    private var alertOn = true
    private var over = false

    private val endCheck = Runnable { onEnd() }
    private val ringTick = object : Runnable {
        override fun run() {
            if (!ringing) return
            try { ringtone?.let { if (!it.isPlaying) it.play() } } catch (_: Exception) { }
            buzz()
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
                handler.removeCallbacks(endCheck)
                patient = intent?.getStringExtra(EXTRA_PATIENT) ?: ""
                endAt = intent?.getLongExtra(EXTRA_END, 0L) ?: 0L
                alertOn = intent?.getBooleanExtra(EXTRA_ALERT, true) ?: true
                over = endAt <= System.currentTimeMillis()
                ServiceCompat.startForeground(
                    this, NOTIF_ID, build(),
                    if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0,
                )
                if (!over) handler.postDelayed(endCheck, endAt - System.currentTimeMillis())
                return START_NOT_STICKY
            }
        }
        stopSelf()
        return START_NOT_STICKY
    }

    private fun onEnd() {
        over = true
        notifyNow()
        if (!alertOn) return
        try {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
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
        handler.removeCallbacks(endCheck)
        activeId = -1L
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    @Suppress("DEPRECATION")
    private fun buzz() {
        try {
            val v = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 400, 200, 400), -1))
        } catch (_: Exception) { }
    }

    private fun notifyNow() {
        try { getSystemService(android.app.NotificationManager::class.java).notify(NOTIF_ID, build()) } catch (_: Exception) { }
    }

    private fun build(): Notification {
        val b = NotificationCompat.Builder(this, Notify.CH_TIMER)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle(patient)
            .setContentText(getString(if (over) R.string.timer_over else R.string.timer_running))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(Notify.openApp(this))
            .setUsesChronometer(true)
            .setWhen(endAt)
            .setShowWhen(true)
            .setChronometerCountDown(!over)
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
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "start"
        const val ACTION_STOP = "stop"
        const val ACTION_STOP_ALARM = "stop_alarm"
        private const val EXTRA_PATIENT = "p"
        private const val EXTRA_END = "e"
        private const val EXTRA_ALERT = "a"
        private const val NOTIF_ID = 1001

        @Volatile var ringing = false
        @Volatile var activeId = -1L

        fun start(ctx: Context, id: Long, patient: String, endAtMs: Long, alert: Boolean) {
            activeId = id
            ContextCompat.startForegroundService(
                ctx,
                Intent(ctx, TimerService::class.java).setAction(ACTION_START)
                    .putExtra(EXTRA_PATIENT, patient).putExtra(EXTRA_END, endAtMs).putExtra(EXTRA_ALERT, alert),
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
