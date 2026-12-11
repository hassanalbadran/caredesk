package com.hasn2mr.caredesk.admin.data

import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateCheckerTest {
    private fun rel(tag: String, pre: Boolean = false, draft: Boolean = false, apk: String? = "CareDesk-Admin-X.apk") =
        """{"tag_name":"$tag","prerelease":$pre,"draft":$draft,"body":"notes $tag","assets":[""" +
            (if (apk != null) """{"name":"$apk","size":1234,"browser_download_url":"https://example.test/$tag/$apk"}""" else "") + "]}"

    private fun checker(vararg releases: String): Pair<UpdateChecker, MockWebServer> {
        val s = MockWebServer()
        s.enqueue(MockResponse().setResponseCode(200).setBody("[" + releases.joinToString(",") + "]"))
        s.start()
        return UpdateChecker("o/r", "android-v", s.url("/").toString().trimEnd('/')) to s
    }

    @Test fun versionOrdering() {
        assertTrue(Versions.compare("1.10.0", "1.9.9") > 0)
        assertTrue(Versions.compare("1.0.0", "1.0.0-beta.3") > 0)
        assertTrue(Versions.compare("0.1.0-beta.3", "0.1.0-beta.2") > 0)
        assertTrue(Versions.compare("0.1.0-beta.10", "0.1.0-beta.9") > 0)
        assertTrue(Versions.compare("1.0", "1.0.0") == 0)
        assertEquals(0, Versions.compare("garbage", "1.0.0"))
    }

    @Test fun newerStableIsOffered() = runTest {
        val (c, s) = checker(rel("android-v1.0.2"), rel("android-v1.1.0"), rel("android-v1.0.0"))
        val r = c.check("1.0.2") as UpdateCheck.Available
        assertEquals("1.1.0", r.info.version)
        assertEquals("https://example.test/android-v1.1.0/CareDesk-Admin-X.apk", r.info.apkUrl)
        assertEquals("/repos/o/r/releases?per_page=30", s.takeRequest().path)
    }

    @Test fun stableInstallIgnoresPrereleasesAndForeignTags() = runTest {
        val (c, _) = checker(rel("android-v2.0.0-beta.1", pre = true), rel("v9.9.9"), rel("android-v1.0.2"))
        assertEquals(UpdateCheck.UpToDate, c.check("1.0.2"))
    }

    @Test fun betaInstallSeesNewerBeta() = runTest {
        val (c, _) = checker(rel("android-v0.1.0-beta.3", pre = true), rel("android-v0.1.0-beta.2", pre = true))
        val r = c.check("0.1.0-beta.2") as UpdateCheck.Available
        assertEquals("0.1.0-beta.3", r.info.version); assertTrue(r.info.prerelease)
    }

    @Test fun draftsAndReleasesWithoutApkAreSkipped() = runTest {
        val (c, _) = checker(rel("android-v3.0.0", draft = true), rel("android-v2.0.0", apk = null), rel("android-v1.5.0"))
        assertEquals("1.5.0", (c.check("1.0.0") as UpdateCheck.Available).info.version)
    }

    @Test fun devBuildsAreNeverOfferedUpdates() = runTest {
        val (c, _) = checker(rel("android-v9.0.0"))
        assertEquals(UpdateCheck.Skipped, c.check("0.1.0-dev"))
    }

    @Test fun failuresAreReportedNotThrown() = runTest {
        val s = MockWebServer(); s.enqueue(MockResponse().setResponseCode(403)); s.start()
        assertEquals(UpdateCheck.Failed("RATE_LIMIT"), UpdateChecker("o/r", "android-v", s.url("/").toString().trimEnd('/')).check("1.0.0"))
        val dead = MockWebServer(); dead.start(); val url = dead.url("/").toString().trimEnd('/'); dead.shutdown()
        assertEquals(UpdateCheck.Failed("OFFLINE"), UpdateChecker("o/r", "android-v", url).check("1.0.0"))
        val bad = MockWebServer(); bad.enqueue(MockResponse().setBody("<html>")); bad.start()
        assertEquals(UpdateCheck.Failed("BAD_RESPONSE"), UpdateChecker("o/r", "android-v", bad.url("/").toString().trimEnd('/')).check("1.0.0"))
    }
}
