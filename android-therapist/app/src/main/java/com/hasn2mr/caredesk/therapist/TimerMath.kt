package com.hasn2mr.caredesk.therapist

import java.util.Locale

/** Pure functions for the session clock (unit-tested; no Android types). */
object TimerMath {
    fun mmss(sec: Long): String {
        val s = maxOf(0L, sec)
        return String.format(Locale.US, "%02d:%02d", s / 60, s % 60)
    }

    /** Planned length in seconds: the adjusted timer, else the session type's length, else 30 minutes. */
    fun plannedSec(timerMin: Int, plannedMin: Int): Long {
        val m = if (timerMin > 0) timerMin else if (plannedMin > 0) plannedMin else 30
        return m * 60L
    }

    fun elapsedSec(timerStart: Long, nowMs: Long): Long = maxOf(0L, (nowMs - timerStart) / 1000)

    /** 0 = plenty of time, 1 = last 5 minutes or last fifth of the session, 2 = over time. */
    fun phase(leftSec: Long, plannedSec: Long): Int = when {
        leftSec < 0 -> 2
        leftSec <= 300 || leftSec * 5 <= plannedSec -> 1
        else -> 0
    }

    /** Share of the session still left, 0..1 (what the ring shows). */
    fun fraction(leftSec: Long, plannedSec: Long): Float =
        if (plannedSec <= 0) 0f else leftSec.coerceIn(0L, plannedSec).toFloat() / plannedSec

    fun endAtMs(timerStart: Long, plannedSec: Long): Long = timerStart + plannedSec * 1000
}
