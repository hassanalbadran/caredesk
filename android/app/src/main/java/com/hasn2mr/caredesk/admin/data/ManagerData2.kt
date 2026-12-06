package com.hasn2mr.caredesk.admin.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Staff attendance for one day (therapists + doctors). `status`: in, out, extra, off, absent, late_absent, expected. in/out are epoch ms. */
@Serializable data class StaffRow(
    val kind: String = "", val id: Long = 0, val name: String = "", val status: String = "", val late: Int = 0, val ranges: String = "",
    @SerialName("in") val inAt: Long? = null, val out: Long? = null, val sessions: Int = 0, val done: Int = 0,
)
@Serializable data class StaffData(val date: String = "", val staff: List<StaffRow> = emptyList())

/** Doctor queue rows with live timers (seconds). `status`: booked, arrived, in_room, away, finished. */
@Serializable data class DoctorVisit(val id: Long = 0, val doctor: String = "", val seq: Int = 0, val patient: String = "", val phone: String? = null, val status: String = "booked", val wait: Int = 0, val consult: Int = 0, val away: Int = 0)
@Serializable data class DoctorsData(val date: String = "", val items: List<DoctorVisit> = emptyList())

@Serializable data class HistEvent(val ts: Long = 0, val actor: String? = null, val action: String = "", val entity: String? = null)
@Serializable data class HistoryData(val date: String = "", val events: List<HistEvent> = emptyList(), val snapshots: Int = 0)

@Serializable data class LateItem(val id: Long = 0, val ts: Long = 0, val kind: String = "", val minutes: Int? = null, val text: String = "")
@Serializable data class OffItem(val therapist: String = "", val count: Int = 0)
@Serializable data class Gap(val start: String = "", val end: String = "")
@Serializable data class FreeItem(val name: String = "", val gaps: List<Gap> = emptyList())
@Serializable data class PlaneData(val date: String = "", val late: List<LateItem> = emptyList(), val off: List<OffItem> = emptyList(), val free: List<FreeItem> = emptyList(), val snapshots: Int = 0)
