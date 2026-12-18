package com.hasn2mr.caredesk.therapist

import org.json.JSONArray
import org.json.JSONObject

data class Center(val id: String, val name: String)

data class Session(
    val id: Long,
    val date: String,
    val time: String,
    val status: String,
    val patient: String,
    val type: String,
    val device: String,
    val queue: Int = 0,
    val waitMin: Int = 0,
    val attendedAt: Long = 0,
    val timerStart: Long = 0,
    val timerMin: Int = 0,
) {
    val detail get() = listOf(type, device).filter { it.isNotBlank() }.joinToString(" - ")
}

data class WeekData(val from: String, val sessions: List<Session>)
data class TodayData(val date: String, val sessions: List<Session>)
data class WaitingData(val next: Session?, val others: List<Session>, val running: List<Session>)
data class FinishedData(val sessions: List<Session>)

data class SessionDetail(
    val id: Long,
    val status: String,
    val patient: String,
    val detail: String,
    val plannedMin: Int,
    val timerStart: Long,
    val timerMin: Int,
    val attendedAt: Long,
) {
    val running get() = status == "in_session" && timerStart > 0
    val finished get() = status == "attended"
    val plannedSec get() = TimerMath.plannedSec(timerMin, plannedMin)
}

private fun JSONObject.str(k: String): String = if (isNull(k)) "" else optString(k, "")

fun JSONObject.toSession() = Session(
    id = optLong("id"), date = str("date"), time = str("time"), status = str("status"), patient = str("patient"),
    type = str("type"), device = str("device"), queue = optInt("queue"), waitMin = optInt("waitMin"),
    attendedAt = optLong("attendedAt"), timerStart = optLong("timerStart"), timerMin = optInt("timerMin"),
)

private fun JSONArray?.sessions(): List<Session> =
    if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it)?.toSession() }

object Parse {
    fun centers(a: JSONArray?): List<Center> =
        if (a == null) emptyList() else (0 until a.length()).mapNotNull { i ->
            a.optJSONObject(i)?.let { Center(it.optString("id"), it.optString("name", it.optString("id"))) }
        }

    fun week(o: JSONObject) = WeekData(o.optString("from"), o.optJSONArray("sessions").sessions())
    fun today(o: JSONObject) = TodayData(o.optString("date"), o.optJSONArray("sessions").sessions())
    fun finished(o: JSONObject) = FinishedData(o.optJSONArray("sessions").sessions())
    fun waiting(o: JSONObject) = WaitingData(
        next = o.optJSONObject("next")?.toSession(),
        others = o.optJSONArray("others").sessions(),
        running = o.optJSONArray("running").sessions(),
    )

    fun detail(o: JSONObject) = SessionDetail(
        id = o.optLong("id"), status = o.optString("status"), patient = o.optString("patient"),
        detail = listOf(o.optString("type", ""), o.optString("device", "")).filter { it.isNotBlank() && it != "null" }.joinToString(" - "),
        plannedMin = o.optInt("plannedMin"), timerStart = o.optLong("timerStart"), timerMin = o.optInt("timerMin"),
        attendedAt = o.optLong("attendedAt"),
    )
}
