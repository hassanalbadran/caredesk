package com.hasn2mr.caredesk.monitor

import org.junit.Assert.assertEquals
import org.junit.Test

class FormatTest {
    @Test fun clockStringsUseLatinDigits() {
        assertEquals("05:09", mmss(309))
        assertEquals("00:30", mmss(-30))
        assertEquals("30:00", mmss(1800))
    }
}
