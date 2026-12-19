package com.hasn2mr.caredesk.therapist

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdaterTest {
    @Test fun higherVersionIsNewer() {
        assertTrue(Updater.newer("1.1.0", "1.0.0"))
        assertTrue(Updater.newer("1.10.0", "1.9.0"))
        assertTrue(Updater.newer("2.0", "1.9.9"))
        assertTrue(Updater.newer("v1.0.1", "1.0.0"))
    }

    @Test fun sameOrOlderIsNotNewer() {
        assertFalse(Updater.newer("1.0.0", "1.0.0"))
        assertFalse(Updater.newer("1.0", "1.0.0"))
        assertFalse(Updater.newer("1.0.0", "1.1.0"))
    }
}
