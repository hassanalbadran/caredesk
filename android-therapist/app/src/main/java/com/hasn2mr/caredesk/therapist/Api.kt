package com.hasn2mr.caredesk.therapist

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

class AuthException : Exception("unauthorized")
class OfflineException : Exception("offline")
class ApiException(message: String) : Exception(message)

/** The only network door: the therapist site's auth and api routes (the same ones the web app uses). */
object Api {
    private fun call(method: String, path: String, body: JSONObject?, token: String?): JSONObject {
        val conn = URL(BuildConfig.BASE_URL + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 10000
            conn.readTimeout = 15000
            conn.setRequestProperty("Accept", "application/json")
            if (token != null) conn.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val json = try { JSONObject(text) } catch (e: Exception) { JSONObject() }
            if (code == 401 && token != null) throw AuthException()
            if (code !in 200..299 || !json.optBoolean("ok")) throw ApiException(json.optString("error", "error"))
            return json
        } catch (e: IOException) {
            throw OfflineException()
        } finally {
            conn.disconnect()
        }
    }

    suspend fun login(email: String, password: String): JSONObject = withContext(Dispatchers.IO) {
        call("POST", "/auth/login", JSONObject().put("email", email).put("password", password), null)
    }

    suspend fun me(token: String): JSONObject = withContext(Dispatchers.IO) { call("GET", "/auth/me", null, token) }

    /** POST /api/<cmd>?center=<id>; returns the "data" object. */
    suspend fun cmd(token: String, center: String, cmd: String, args: JSONObject = JSONObject()): JSONObject =
        withContext(Dispatchers.IO) {
            call("POST", "/api/$cmd?center=" + java.net.URLEncoder.encode(center, "UTF-8"), args, token)
                .optJSONObject("data") ?: JSONObject()
        }
}
