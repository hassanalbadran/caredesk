package com.hasn2mr.caredesk.monitor

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

class AuthException : Exception("unauthorized")
class OfflineException : Exception("offline")
/** [code] is the hub's own error word (for example "offline" when the clinic PC is not connected, "timeout", "NO_SLOT"). */
class ApiException(val code: String) : Exception(code)

/** The only network door: the CareDesk hub. The centre token (from the e-mail + centre code sign-in) travels in a header and is never part of the app. */
object Api {
    private fun call(method: String, path: String, body: JSONObject?, key: String): JSONObject {
        val conn = URL(BuildConfig.HUB_URL.trimEnd('/') + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 10000
            conn.readTimeout = 30000
            conn.setRequestProperty("Accept", "application/json")
            if (key.isNotEmpty()) conn.setRequestProperty("Authorization", "Bearer " + key)
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val json = try { JSONObject(text) } catch (e: Exception) { JSONObject() }
            if (code == 401) throw AuthException()
            if (code == 429) throw ApiException("TOO_MANY")
            if (code !in 200..299 || !json.optBoolean("ok")) throw ApiException(json.optString("error", "HTTP_$code"))
            return json
        } catch (e: IOException) {
            throw OfflineException()
        } finally {
            conn.disconnect()
        }
    }

    /** E-mail + the centre's own code -> a token that only works for that centre. */
    suspend fun login(email: String, code: String): JSONObject = withContext(Dispatchers.IO) { call("POST", "/v1/admin/login", JSONObject().put("email", email).put("code", code), "") }

    suspend fun centers(key: String): JSONObject = withContext(Dispatchers.IO) { call("GET", "/v1/centers", null, key) }
    suspend fun status(key: String, center: String): JSONObject = withContext(Dispatchers.IO) { call("GET", "/v1/c/${enc(center)}/status", null, key).optJSONObject("data") ?: JSONObject() }

    /** Runs a command on the clinic PC and returns its "data". */
    suspend fun cmd(key: String, center: String, cmd: String, args: JSONObject = JSONObject()): JSONObject = withContext(Dispatchers.IO) {
        val r = call("POST", "/v1/c/${enc(center)}/cmd", JSONObject().put("cmd", cmd).put("args", args), key)
        r.optJSONObject("data") ?: JSONObject()
    }

    /** Gives the hub this phone's push token (the hub sends clinic alerts to it). */
    suspend fun registerPush(key: String, token: String) { withContext(Dispatchers.IO) { call("POST", "/v1/push/register", JSONObject().put("token", token), key) } }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
}
