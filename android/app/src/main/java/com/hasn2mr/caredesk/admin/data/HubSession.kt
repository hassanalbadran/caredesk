package com.hasn2mr.caredesk.admin.data

import com.hasn2mr.caredesk.admin.BuildConfig
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/** Gets (and caches) the hub token for the ACTIVE account from the GAS server, and exposes a [HubClient] that uses it. */
class HubSession(private val gas: GasClient, private val accounts: AccountStore) {
    val configured: Boolean get() = BuildConfig.HUB_URL.isNotBlank()
    @Volatile var center: String = ""; private set
    @Volatile var lastError: String = ""; private set
    private var cachedFor: String = ""
    private var cachedToken: String = ""

    private suspend fun token(force: Boolean): String? {
        val acc = accounts.state.first().active ?: return null
        if (!force && cachedFor == acc.id && cachedToken.isNotEmpty()) return cachedToken
        val r = gas.post(buildJsonObject { put("action", "linkToken"); put("session", acc.session); put("kind", "own") })
        if (r["ok"]?.jsonPrimitive?.content != "true") { lastError = r["code"]?.jsonPrimitive?.content ?: "ERR"; return null }
        lastError = ""; center = r["center"]?.jsonPrimitive?.content.orEmpty()
        cachedFor = acc.id; cachedToken = r["token"]?.jsonPrimitive?.content.orEmpty()
        return cachedToken.ifEmpty { null }
    }

    val client = HubClient(BuildConfig.HUB_URL, { force -> token(force) })

    /** Ensures a token exists so [center] is known; returns the centre id or null (see [lastError]: NO_CENTER, EXPIRED, AUTH, OFFLINE…). */
    suspend fun ensureCenter(): String? { if (token(false) == null) return null; return center.ifEmpty { null } }
}
