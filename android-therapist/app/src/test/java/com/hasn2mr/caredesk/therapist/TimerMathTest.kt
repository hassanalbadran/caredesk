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
}
