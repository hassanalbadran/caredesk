package com.hasn2mr.caredesk.therapist

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.Locale

object Notify {
    const val CH_TIMER = "timer"
    const val CH_ARRIVE = "arrivals"
    const val CH_END = "session_end"
    const val CH_WAIT = "waiting"
    const val ID_WAIT = 1002

    fun channels(ctx: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_TIMER, ctx.getString(R.string.ch_timer), NotificationManager.IMPORTANCE_LOW).apply {
            setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
        nm.createNotificationChannel(NotificationChannel(CH_ARRIVE, ctx.getString(R.string.ch_arrive), NotificationManager.IMPORTANCE_HIGH).apply {
            enableVibration(true); vibrationPattern = longArrayOf(0, 220, 110, 220); enableLights(true); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
        // the ringing and buzzing at the end are done by TimerService itself (alarm volume, chosen tone); this channel only pops the card up
        nm.createNotificationChannel(NotificationChannel(CH_END, ctx.getString(R.string.ch_end), NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(null, null); enableVibration(false); setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
        nm.createNotificationChannel(NotificationChannel(CH_WAIT, ctx.getString(R.string.ch_wait), NotificationManager.IMPORTANCE_LOW).apply {
            setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
    }

    fun canPost(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun openApp(ctx: Context): PendingIntent = PendingIntent.getActivity(
        ctx, 0, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    /**
     * Asks Android 16+ to show this ongoing notification as a chip in the status bar (the "live" pill beside the camera) and on supported lock screens.
     * Older versions simply ignore these extras.
     */
    fun NotificationCompat.Builder.promote(shortText: String? = null): NotificationCompat.Builder {
        val b = Bundle()
        b.putBoolean("android.requestPromotedOngoing", true)
        if (shortText != null) b.putString("android.shortCriticalText", shortText)
        return addExtras(b)
    }

    @SuppressLint("MissingPermission")
    fun arrival(ctx: Context, patient: String, id: Long) {
        Store(ctx).addLog(NotifItem(System.currentTimeMillis(), "arrive", ctx.getString(R.string.arrived_title), patient))
        if (!canPost(ctx)) return
        val n = NotificationCompat.Builder(ctx, CH_ARRIVE)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle(ctx.getString(R.string.arrived_title))
            .setContentText(patient)
            .setColor(0xFF235347.toInt())
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setContentIntent(openApp(ctx))
            .build()
        NotificationManagerCompat.from(ctx).notify(2000 + (id % 1000).toInt(), n)
        Haptics.play(ctx, Haptics.Kind.CLICK)
    }

    /** A push that arrived while the app was closed. */
    @SuppressLint("MissingPermission")
    fun push(ctx: Context, title: String, text: String) {
        Store(ctx).addLog(NotifItem(System.currentTimeMillis(), "push", title, text))
        if (!canPost(ctx)) return
        val n = NotificationCompat.Builder(ctx, CH_ARRIVE)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle(title)
            .setContentText(text)
            .setColor(0xFF235347.toInt())
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setContentIntent(openApp(ctx))
            .build()
        NotificationManagerCompat.from(ctx).notify(5000 + (text.hashCode() and 0x3ff), n)
    }

    /**
     * The permanent card for the patient who is waiting: name, how long they have waited (a live count-up) and how many others are behind.
     * Disappears by itself after 30 minutes without a refresh so it never shows an old state.
     */
    @SuppressLint("MissingPermission")
    fun waiting(ctx: Context, next: Session?, others: Int) {
        val nm = NotificationManagerCompat.from(ctx)
        if (next == null || !canPost(ctx) || !Store(ctx).persistent) { nm.cancel(ID_WAIT); return }
        val waited = next.waitMin.coerceAtLeast(0)
        val line = String.format(Locale.US, T.waited, waited) + if (others > 0) "  |  " + String.format(Locale.US, T.moreWaiting, others) else ""
        val n = NotificationCompat.Builder(ctx, CH_WAIT)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle(T.nextLbl + ": " + next.patient)
            .setContentText(line)
            .setSubText(next.detail.ifBlank { T.waitingList })
            .setStyle(NotificationCompat.BigTextStyle().bigText(line))
            .setColor(0xFF235347.toInt())
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(ctx))
            .setUsesChronometer(true)
            .setWhen(System.currentTimeMillis() - waited * 60_000L)
            .setShowWhen(true)
            .setTimeoutAfter(30 * 60_000L)
            .build()
        nm.notify(ID_WAIT, n)
    }
}
