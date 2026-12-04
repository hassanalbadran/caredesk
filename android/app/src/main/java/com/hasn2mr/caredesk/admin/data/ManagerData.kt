package com.hasn2mr.caredesk.admin.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement

@Serializable data class SessionRow(
    val id: Long = 0, val time: String = "", val end: String = "", val status: String = "booked", val seq: Int? = null, val total: Int? = null,
    val arrivedAt: Long? = null, val timerStart: Long? = null, val timerMin: Int? = null,
    val patientId: Long = 0, val patient: String = "", val phone: String? = null, val type: String? = null, val device: String? = null, val therapist: String? = null,
)
@Serializable data class DoctorQ(val id: Long = 0, val patient: String = "", val phone: String? = null, val status: String = "booked", val seq: Int = 0, val doctor: String = "")
@Serializable data class DayCounts(val total: Int = 0, val arrived: Int = 0, val done: Int = 0)
@Serializable data class DayData(val date: String = "", val now: Long = 0, val sessions: List<SessionRow> = emptyList(), val doctorQueue: List<DoctorQ> = emptyList(), val counts: DayCounts = DayCounts())
@Serializable data class MonthDay(val date: String = "", val n: Int = 0, val done: Int? = null)
@Serializable data class MonthData(val ym: String = "", val days: List<MonthDay> = emptyList())
@Serializable data class PatientRow(val id: Long = 0, val name: String = "", val phone: String? = null, val age: Int? = null, val gender: String? = null, val status: String? = null, val sessions: Int = 0, val next: String? = null)
@Serializable data class PatientsData(val patients: List<PatientRow> = emptyList())
@Serializable data class PatientFull(val id: Long = 0, val name: String = "", val phone: String? = null, val phone2: String? = null, val age: Int? = null, val gender: String? = null, val address: String? = null, val notes: String? = null, val status: String? = null)
@Serializable data class PatientSess(val id: Long = 0, val date: String = "", val time: String = "", val status: String = "booked", val seq: Int? = null, val total: Int? = null, val type: String? = null, val device: String? = null, val therapist: String? = null)
@Serializable data class PatientDetail(val patient: PatientFull = PatientFull(), val sessions: List<PatientSess> = emptyList())
@Serializable data class TherapistRow(val id: Long = 0, val name: String = "", val start: String? = null, val end: String? = null, val days: String? = null, val today: Int = 0)
@Serializable data class DeviceRow(val id: Long = 0, val name: String = "", val today: Int = 0)
@Serializable data class DoctorRow(val id: Long = 0, val name: String = "", val start: String? = null, val end: String? = null, val today: Int = 0)
@Serializable data class TeamData(val date: String = "", val therapists: List<TherapistRow> = emptyList(), val devices: List<DeviceRow> = emptyList(), val doctors: List<DoctorRow> = emptyList())
@Serializable data class ActItem(val id: Long = 0, val ts: Long = 0, val actor: String? = null, val action: String = "", val entity: String? = null, val entityId: String? = null, val detail: String? = null)
@Serializable data class ActivityData(val items: List<ActItem> = emptyList())

/** Read-only views of the manager's own centre, served by the clinic PC through the hub (the hub token already limits the phone to that one centre). */
class ManagerRepo(@PublishedApi internal val hub: HubSession) {
    val json = Json { ignoreUnknownKeys = true; coerceInputValues = true }

    suspend inline fun <reified T> get(cmd: String, args: Map<String, String> = emptyMap()): HubResult<T> {
        val center = hub.ensureCenter() ?: return HubResult.Err(hub.lastError.ifEmpty { "AUTH" })
        return when (val r = hub.client.command(center, cmd, JsonObject(args.mapValues { JsonPrimitive(it.value) }))) {
            is HubResult.Err -> r
            is HubResult.Ok -> try { HubResult.Ok(json.decodeFromJsonElement<T>(r.value)) } catch (e: Exception) { HubResult.Err("BAD_RESPONSE") }
        }
    }
    val centerId: String get() = hub.center
}
