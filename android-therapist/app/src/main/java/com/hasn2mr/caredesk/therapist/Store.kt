package com.hasn2mr.caredesk.therapist

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class NotifItem(val ms: Long, val kind: String, val title: String, val text: String)

/** Small on-device store: the sign-in, the chosen centre, settings and the last data (so a bad connection still shows something). */
class Store(ctx: Context) {
    private val p = ctx.getSharedPreferences("caredesk_therapist", Context.MODE_PRIVATE)
    private val q = ctx.getSharedPreferences("caredesk_settings", Context.MODE_PRIVATE) // device settings: kept when someone signs out

    var token: String? get() = p.getString("t", null); set(v) = p.edit().putString("t", v).apply()
    var name: String get() = p.getString("n", "") ?: ""; set(v) = p.edit().putString("n", v).apply()
    var email: String get() = p.getString("e", "") ?: ""; set(v) = p.edit().putString("e", v).apply()
    var center: String? get() = p.getString("c", null); set(v) = p.edit().putString("c", v).apply()
    var lastUpd: Long get() = p.getLong("lu", 0L); set(v) = p.edit().putLong("lu", v).apply()
    var pushSig: String get() = p.getString("ps", "") ?: ""; set(v) = p.edit().putString("ps", v).apply()
    var alertOn: Boolean get() = q.getBoolean("alert", true); set(v) = q.edit().putBoolean("alert", v).apply()
    var vibrate: Boolean get() = q.getBoolean("vib", true); set(v) = q.edit().putBoolean("vib", v).apply()
    /** 1 soft, 2 normal, 3 strong */
    var vibStrength: Int get() = q.getInt("vibs", 2).coerceIn(1, 3); set(v) = q.edit().putInt("vibs", v).apply()
    var ringtone: String? get() = q.getString("tone", null); set(v) = q.edit().putString("tone", v).apply()
    var warn5: Boolean get() = q.getBoolean("w5", true); set(v) = q.edit().putBoolean("w5", v).apply()
    var warn1: Boolean get() = q.getBoolean("w1", true); set(v) = q.edit().putBoolean("w1", v).apply()
    var persistent: Boolean get() = q.getBoolean("pers", true); set(v) = q.edit().putBoolean("pers", v).apply()
    var keepAwake: Boolean get() = q.getBoolean("awake", true); set(v) = q.edit().putBoolean("awake", v).apply()
    var logSeen: Long get() = q.getLong("logseen", 0L); set(v) = q.edit().putLong("logseen", v).apply()

    /** The last notifications this phone showed (arrivals, pushes), newest first. Cleared on sign-out. */
    fun log(): List<NotifItem> = try {
        val a = JSONArray(q.getString("log", "[]"))
        (0 until a.length()).mapNotNull { i -> a.optJSONObject(i)?.let { NotifItem(it.optLong("t"), it.optString("k"), it.optString("a"), it.optString("b")) } }
    } catch (e: Exception) { emptyList() }

    fun addLog(i: NotifItem) {
        val all = listOf(i) + log()
        val a = JSONArray(); all.take(40).forEach { a.put(JSONObject().put("t", it.ms).put("k", it.kind).put("a", it.title).put("b", it.text)) }
        q.edit().putString("log", a.toString()).apply()
    }

    fun clearLog() = q.edit().remove("log").apply()

    var centers: List<Center>
        get() = try { Parse.centers(JSONArray(p.getString("cs", "[]"))) } catch (e: Exception) { emptyList() }
        set(v) {
            val a = JSONArray(); v.forEach { a.put(JSONObject().put("id", it.id).put("name", it.name)) }
            p.edit().putString("cs", a.toString()).apply()
        }

    fun cache(center: String, key: String): JSONObject? =
        try { p.getString("cache.$center.$key", null)?.let { JSONObject(it) } } catch (e: Exception) { null }

    fun putCache(center: String, key: String, o: JSONObject) = p.edit().putString("cache.$center.$key", o.toString()).apply()

    fun signOut() { p.edit().clear().apply(); clearLog() }
}
