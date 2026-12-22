package com.hasn2mr.caredesk.therapist

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/** One place for every vibration: short taps for buttons, a double pulse for warnings, a long pattern for the end of a session. Scaled by the strength chosen in settings. */
object Haptics {
    enum class Kind { TICK, CLICK, HEAVY, WARN, DONE, END }

    private fun vibrator(ctx: Context): Vibrator? =
        if (Build.VERSION.SDK_INT >= 31) ctx.getSystemService(VibratorManager::class.java)?.defaultVibrator
        else @Suppress("DEPRECATION") (ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)

    /** (timings in ms starting with a pause, relative amplitudes 0..1 for each step) */
    private fun pattern(k: Kind): Pair<LongArray, FloatArray> = when (k) {
        Kind.TICK -> longArrayOf(0, 10) to floatArrayOf(0f, 0.55f)
        Kind.CLICK -> longArrayOf(0, 22) to floatArrayOf(0f, 0.8f)
        Kind.HEAVY -> longArrayOf(0, 48) to floatArrayOf(0f, 1f)
        Kind.WARN -> longArrayOf(0, 70, 90, 70) to floatArrayOf(0f, 1f, 0f, 1f)
        Kind.DONE -> longArrayOf(0, 40, 70, 40, 70, 140) to floatArrayOf(0f, 0.5f, 0f, 0.75f, 0f, 1f)
        Kind.END -> longArrayOf(0, 400, 200, 400) to floatArrayOf(0f, 1f, 0f, 1f)
    }

    fun play(ctx: Context, k: Kind) {
        val st = Store(ctx)
        if (!st.vibrate) return
        try {
            val v = vibrator(ctx) ?: return
            if (!v.hasVibrator()) return
            val (t, a) = pattern(k)
            val scale = when (st.vibStrength) { 1 -> 0.3f; 3 -> 1f; else -> 0.62f }
            val amps = IntArray(a.size) { i -> if (a[i] <= 0f) 0 else (a[i] * scale * 255).toInt().coerceIn(1, 255) }
            v.vibrate(VibrationEffect.createWaveform(t, amps, -1))
        } catch (_: Exception) { /* no vibration motor, or blocked: never crash for a buzz */ }
    }
}
