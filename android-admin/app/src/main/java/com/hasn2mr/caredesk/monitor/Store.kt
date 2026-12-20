package com.hasn2mr.caredesk.monitor

import android.content.Context

/** The centre token, the manager e-mail and the chosen centre stay on this phone only (private app storage, excluded from backups). */
class Store(ctx: Context) {
    private val p = ctx.getSharedPreferences("caredesk_monitor", Context.MODE_PRIVATE)
    var key: String? get() = p.getString("k", null); set(v) = p.edit().putString("k", v).apply()
    var email: String? get() = p.getString("e", null); set(v) = p.edit().putString("e", v).apply()
    var center: String? get() = p.getString("c", null); set(v) = p.edit().putString("c", v).apply()
    var lastUpd: Long get() = p.getLong("lu", 0L); set(v) = p.edit().putLong("lu", v).apply()
    var pushSig: String get() = p.getString("ps", "") ?: ""; set(v) = p.edit().putString("ps", v).apply()
    var alerts: Boolean get() = p.getBoolean("alerts", true); set(v) = p.edit().putBoolean("alerts", v).apply()
    fun clear() = p.edit().clear().apply()
}
