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

    fun endAtMs(timerStart: Long, plannedSec: Long): Long = timerStart + plannedSec * 1000
}
