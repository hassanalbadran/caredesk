package com.hasn2mr.caredesk.admin.data

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.jsonObject
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HubClientTest {
    private fun server(vararg r: MockResponse) = MockWebServer().also { s -> r.forEach { s.enqueue(it) }; s.start() }
    private fun ok(body: String) = MockResponse().setResponseCode(200).setBody(body)

    @Test fun statusParsesDevicesAndQueue() = runTest {
        val s = server(ok("""{"ok":true,"data":{"online":true,"devices":[{"name":"PC-1","version":"1.2.2","lastSeen":5,"live":true}],"queued":3,"lastOnline":null}}"""))
        val r = HubClient(s.url("/").toString(), { "tok" }).status("babil")
        val v = (r as HubResult.Ok).value
        assertTrue(v.online); assertEquals(3, v.queued); assertEquals("PC-1", v.devices[0].name)
        val req = s.takeRequest(); assertEquals("/v1/c/babil/status", req.path); assertEquals("Bearer tok", req.getHeader("Authorization"))
    }

    @Test fun expiredTokenIsRefreshedOnce() = runTest {
        val s = server(MockResponse().setResponseCode(401).setBody("""{"ok":false,"error":"unauthorized"}"""), ok("""{"ok":true,"data":[{"id":"babil","name":"Babil"}]}"""))
        val calls = mutableListOf<Boolean>()
        val r = HubClient(s.url("/").toString(), { force -> calls.add(force); if (force) "new" else "old" }).centers()
        assertEquals("babil", (r as HubResult.Ok).value[0].id); assertEquals(listOf(false, true), calls)
        s.takeRequest(); assertEquals("Bearer new", s.takeRequest().getHeader("Authorization"))
    }

    @Test fun commandSendsBodyAndReturnsData() = runTest {
        val s = server(ok("""{"ok":true,"data":{"late":[],"free":[]}}"""))
        val r = HubClient(s.url("/").toString(), { "t" }).command("najaf", "planeSummary", JsonObject(emptyMap()))
        assertTrue((r as HubResult.Ok).value.jsonObject.containsKey("late"))
        val req = s.takeRequest(); assertEquals("POST", req.method); assertTrue(req.body.readUtf8().contains("\"cmd\":\"planeSummary\""))
    }

    @Test fun offlineAndMissingHubNeverThrow() = runTest {
        assertEquals("NO_HUB", (HubClient("", { "t" }).status("x") as HubResult.Err).code)
        val s = MockWebServer(); s.start(); val url = s.url("/").toString(); s.shutdown()
        assertEquals("OFFLINE", (HubClient(url, { "t" }).status("x") as HubResult.Err).code)
        assertEquals("AUTH", (HubClient("http://x", { null }).status("x") as HubResult.Err).code)
    }

    @Test fun hubErrorMessageIsSurfaced() = runTest {
        val s = server(MockResponse().setResponseCode(503).setBody("""{"ok":false,"error":"offline"}"""))
        assertEquals("offline", (HubClient(s.url("/").toString(), { "t" }).command("a", "ping") as HubResult.Err).code)
    }
}
