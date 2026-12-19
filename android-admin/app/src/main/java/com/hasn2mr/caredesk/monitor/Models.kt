package com.hasn2mr.caredesk.monitor

import org.json.JSONArray
import org.json.JSONObject

data class Center(val id: String, val name: String)

data class Row(
    val id: Long, val time: String, val end: String, val patient: String, val type: String, val device: String,
    val therapist: String, val status: String, val waitMin: Int, val leftSec: Long?,
) { val detail get() = listOf(type, device, therapist).filter { it.isNotBlank() }.joinToString(" - ") }

data class Load(val name: String, val total: Int, val done: Int, val running: Int)
data class Counts(val total: Int, val booked: Int, val waiting: Int, val running: Int, val done: Int, val late: Int)
data class Live(val date: String, val counts: Counts, val waiting: List<Row>, val running: List<Row>, val late: List<Row>, val therapists: List<Load>, val devices: List<Load>)

data class Mini(val id: Long, val patient: String, val time: String, val end: String, val device: String)
data class Conflict(val date: String, val kind: String, val name: String, val a: Mini, val b: Mini)
data class CcItem(val id: Long, val date: String, val patient: String, val phone: String, val doctor: String, val missing: List<String>)
data class PcStatus(val online: Boolean, val version: String, val queued: Int)

private fun JSONObject.s(k: String) = if (isNull(k)) "" else optString(k, "")
private fun <T> JSONArray?.list(f: (JSONObject) -> T): List<T> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it)?.let(f) }

private fun row(o: JSONObject) = Row(
    o.optLong("id"), o.s("time"), o.s("end"), o.s("patient"), o.s("type"), o.s("device"), o.s("therapist"), o.s("status"),
    o.optInt("waitMin"), if (o.isNull("leftSec") || !o.has("leftSec")) null else o.optLong("leftSec"),
)
private fun load(o: JSONObject) = Load(o.s("name"), o.optInt("total"), o.optInt("done"), o.optInt("running"))
private fun mini(o: JSONObject?) = Mini(o?.optLong("id") ?: 0, o?.s("patient") ?: "", o?.s("time") ?: "", o?.s("end") ?: "", o?.s("device") ?: "")

object Parse {
    fun centers(o: JSONObject): List<Center> = o.optJSONArray("data").list { Center(it.optString("id"), it.s("name").ifBlank { it.optString("id") }) }

    fun live(o: JSONObject): Live {
        val c = o.optJSONObject("counts") ?: JSONObject()
        return Live(
            o.s("date"), Counts(c.optInt("total"), c.optInt("booked"), c.optInt("waiting"), c.optInt("running"), c.optInt("done"), c.optInt("late")),
            o.optJSONArray("waiting").list(::row), o.optJSONArray("running").list(::row), o.optJSONArray("late").list(::row),
            o.optJSONArray("therapists").list(::load), o.optJSONArray("devices").list(::load),
        )
    }

    fun conflicts(o: JSONObject): List<Conflict> = o.optJSONArray("items").list { Conflict(it.s("date"), it.s("kind"), it.s("name"), mini(it.optJSONObject("a")), mini(it.optJSONObject("b"))) }

    fun cc(o: JSONObject): List<CcItem> = o.optJSONArray("items").list {
        CcItem(it.optLong("id"), it.s("date"), it.s("patient"), it.s("phone"), it.s("doctor"), it.s("missing").split(",").filter { x -> x.isNotBlank() })
    }

    fun status(o: JSONObject): PcStatus {
        val devs = o.optJSONArray("devices")
        var version = ""
        if (devs != null) for (i in 0 until devs.length()) { val d = devs.optJSONObject(i); if (d != null && d.optBoolean("live") && d.s("version").isNotBlank()) version = d.s("version") }
        return PcStatus(o.optBoolean("online"), version, o.optInt("queued"))
    }
}
