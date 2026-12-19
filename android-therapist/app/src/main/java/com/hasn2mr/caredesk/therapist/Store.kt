package com.hasn2mr.caredesk.therapist

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Small on-device store: the sign-in, the chosen centre, settings and the last data (so a bad connection still shows something). */
class Store(ctx: Context) {
    private val p = ctx.getSharedPreferences("caredesk_therapist", Context.MODE_PRIVATE)

    var token: String? get() = p.getString("t", null); set(v) = p.edit().putString("t", v).apply()
    var name: String get() = p.getString("n", "") ?: ""; set(v) = p.edit().putString("n", v).apply()
    var email: String get() = p.getString("e", "") ?: ""; set(v) = p.edit().putString("e", v).apply()
    var center: String? get() = p.getString("c", null); set(v) = p.edit().putString("c", v).apply()
    var lastUpd: Long get() = p.getLong("lu", 0L); set(v) = p.edit().putLong("lu", v).apply()
    var pushSig: String get() = p.getString("ps", "") ?: ""; set(v) = p.edit().putString("ps", v).apply()
    var alertOn: Boolean get() = p.getBoolean("alert", true); set(v) = p.edit().putBoolean("alert", v).apply()

    var centers: List<Center>
        get() = try { Parse.centers(JSONArray(p.getString("cs", "[]"))) } catch (e: Exception) { emptyList() }
        set(v) {
            val a = JSONArray(); v.forEach { a.put(JSONObject().put("id", it.id).put("name", it.name)) }
            p.edit().putString("cs", a.toString()).apply()
        }

    fun cache(center: String, key: String): JSONObject? =
        try { p.getString("cache.$center.$key", null)?.let { JSONObject(it) } } catch (e: Exception) { null }

    fun putCache(center: String, key: String, o: JSONObject) = p.edit().putString("cache.$center.$key", o.toString()).apply()

    fun signOut() = p.edit().clear().apply()
}
