package com.hasn2mr.caredesk.therapist

import org.junit.Assert.assertEquals
import org.junit.Test

class TimerMathTest {
    @Test fun formatsMinutesAndSeconds() {
        assertEquals("00:00", TimerMath.mmss(0))
        assertEquals("05:09", TimerMath.mmss(309))
        assertEquals("30:00", TimerMath.mmss(1800))
        assertEquals("00:00", TimerMath.mmss(-5))
    }

    @Test fun plannedFallsBackToTypeThenThirtyMinutes() {
        assertEquals(45 * 60L, TimerMath.plannedSec(45, 20))
        assertEquals(20 * 60L, TimerMath.plannedSec(0, 20))
        assertEquals(30 * 60L, TimerMath.plannedSec(0, 0))
    }

    @Test fun elapsedAndEnd() {
        assertEquals(90L, TimerMath.elapsedSec(1_000_000, 1_090_000))
        assertEquals(0L, TimerMath.elapsedSec(2_000_000, 1_000_000))
        assertEquals(1_000_000 + 600_000L, TimerMath.endAtMs(1_000_000, 600))
    }

    @Test fun phaseAndFraction() {
        assertEquals(0, TimerMath.phase(1200, 1800))
        assertEquals(1, TimerMath.phase(300, 3600)) // last five minutes
        assertEquals(1, TimerMath.phase(300, 1800))
        assertEquals(1, TimerMath.phase(200, 1000)) // last fifth
        assertEquals(2, TimerMath.phase(-1, 1800))
        assertEquals(0.5f, TimerMath.fraction(900, 1800), 0.0001f)
        assertEquals(0f, TimerMath.fraction(-30, 1800), 0.0001f)
        assertEquals(1f, TimerMath.fraction(5000, 1800), 0.0001f)
    }
}
