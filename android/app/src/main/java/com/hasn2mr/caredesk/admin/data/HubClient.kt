package com.hasn2mr.caredesk.admin.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

@Serializable data class HubCenter(val id: String, val name: String = "")
@Serializable data class HubDevice(val name: String = "", val version: String = "", val connectedAt: Long? = null, val lastSeen: Long? = null, val live: Boolean = false)
@Serializable data class HubStatus(val online: Boolean = false, val devices: List<HubDevice> = emptyList(), val queued: Int = 0, val lastOnline: Long? = null)
@Serializable data class HubEvent(val ts: Long = 0, val name: String = "", val data: JsonObject = JsonObject(emptyMap()))

/** Result that never throws: callers stay offline-first and just show the code (OFFLINE, AUTH, NO_HUB, BAD_RESPONSE, or the hub's own error). */
sealed class HubResult<out T> {
    data class Ok<T>(val value: T) : HubResult<T>()
    data class Err(val code: String, val http: Int = 0) : HubResult<Nothing>()
    val okOrNull: T? get() = (this as? Ok)?.value
}

/**
 * REST client for CareDesk Link (the Cloudflare hub). Auth = the signed hub token the GAS server issues to a signed-in account
 * (`linkToken` with kind "own"); [token] is asked again with force=true after one 401 so an expired token heals itself.
 */
class HubClient(
    private val baseUrl: String,
    private val token: suspend (force: Boolean) -> String?,
    private val http: OkHttpClient = OkHttpClient.Builder().connectTimeout(10, TimeUnit.SECONDS).readTimeout(25, TimeUnit.SECONDS).build(),
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val jsonType = "application/json;charset=utf-8".toMediaType()

    private suspend fun call(method: String, path: String, body: JsonObject? = null): HubResult<JsonElement> = withContext(Dispatchers.IO) {
        if (baseUrl.isBlank()) return@withContext HubResult.Err("NO_HUB")
        var force = false
        repeat(2) {
            val tok = token(force) ?: return@withContext HubResult.Err("AUTH")
            val b = Request.Builder().url(baseUrl.trimEnd('/') + path).header("Authorization", "Bearer $tok")
            val req = if (body == null) b.method(method, null).build() else b.method(method, body.toString().toRequestBody(jsonType)).build()
            try {
                http.newCall(req).execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    if (res.code == 401 && !force) { force = true; return@use }
                    val el = try { json.parseToJsonElement(text) } catch (e: Exception) { return@withContext HubResult.Err("BAD_RESPONSE", res.code) }
                    val ok = (el as? JsonObject)?.get("ok")?.let { (it as? JsonPrimitive)?.content == "true" } ?: false
                    return@withContext if (res.isSuccessful && ok) HubResult.Ok(el)
                    else HubResult.Err(((el as? JsonObject)?.get("error") as? JsonPrimitive)?.content ?: "HTTP_${res.code}", res.code)
                }
            } catch (e: IOException) {
                return@withContext HubResult.Err("OFFLINE")
            }
        }
        HubResult.Err("AUTH", 401)
    }

    private inline fun <reified T> HubResult<JsonElement>.data(): HubResult<T> = when (this) {
        is HubResult.Err -> this
        is HubResult.Ok -> try { HubResult.Ok(json.decodeFromJsonElement<T>(value.jsonObject["data"]!!)) } catch (e: Exception) { HubResult.Err("BAD_RESPONSE") }
    }

    suspend fun centers(): HubResult<List<HubCenter>> = call("GET", "/v1/centers").data()
    suspend fun status(center: String): HubResult<HubStatus> = call("GET", "/v1/c/$center/status").data()
    suspend fun events(center: String, since: Long = 0): HubResult<List<HubEvent>> = call("GET", "/v1/c/$center/events?since=$since").data()

    /** Runs a command on the clinic PC (ping, stats, notify, backup, planeSummary); the PC's JSON `data` comes back as-is. */
    suspend fun command(center: String, cmd: String, args: JsonObject = JsonObject(emptyMap())): HubResult<JsonElement> {
        val r = call("POST", "/v1/c/$center/cmd", buildJsonObject { put("cmd", cmd); put("args", args) })
        return when (r) { is HubResult.Err -> r; is HubResult.Ok -> HubResult.Ok(r.value.jsonObject["data"] ?: JsonObject(emptyMap())) }
    }

    /** Registers this phone's FCM token so the hub can push events. */
    suspend fun registerPush(fcmToken: String): HubResult<Unit> =
        when (val r = call("POST", "/v1/push/register", buildJsonObject { put("token", fcmToken) })) { is HubResult.Err -> r; is HubResult.Ok -> HubResult.Ok(Unit) }
}
