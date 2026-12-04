package com.hasn2mr.caredesk.admin.ui.link

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.hasn2mr.caredesk.admin.AppContainer
import com.hasn2mr.caredesk.admin.data.HubEvent
import com.hasn2mr.caredesk.admin.data.HubResult
import com.hasn2mr.caredesk.admin.data.HubStatus
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

@Serializable data class LateRow(val text: String = "", val kind: String = "", val minutes: Int = 0)
@Serializable data class OffRow(val therapist: String = "", val count: Int = 0)
@Serializable data class GapRow(val start: String = "", val end: String = "")
@Serializable data class FreeRow(val name: String = "", val gaps: List<GapRow> = emptyList())
@Serializable data class DaySummary(val date: String = "", val late: List<LateRow> = emptyList(), val off: List<OffRow> = emptyList(), val free: List<FreeRow> = emptyList(), val snapshots: Int = 0)

data class LinkUi(
    val configured: Boolean = true,
    val loading: Boolean = true,
    val center: String = "",
    val error: String = "",
    val status: HubStatus? = null,
    val summary: DaySummary? = null,
    val events: List<HubEvent> = emptyList(),
    val busy: String = "",
    val message: String = "",
)

class LinkViewModel(private val c: AppContainer) : ViewModel() {
    private val json = Json { ignoreUnknownKeys = true }
    private val _ui = MutableStateFlow(LinkUi(configured = c.hub.configured))
    val ui: StateFlow<LinkUi> = _ui

    init {
        if (c.hub.configured) viewModelScope.launch { while (isActive) { load(); delay(30_000) } }
        else _ui.update { it.copy(loading = false) }
    }

    fun refresh() { viewModelScope.launch { load() } }

    private suspend fun load() {
        val center = c.hub.ensureCenter()
        if (center == null) { _ui.update { it.copy(loading = false, error = c.hub.lastError.ifEmpty { "AUTH" }) }; return }
        val hub = c.hub.client
        val st = hub.status(center)
        val ev = hub.events(center, 0)
        val sm = if (st.okOrNull?.online == true) hub.command(center, "planeSummary") else null
        _ui.update {
            it.copy(
                loading = false, center = center,
                error = (st as? HubResult.Err)?.code.orEmpty(),
                status = st.okOrNull ?: it.status,
                events = ev.okOrNull?.sortedByDescending { e -> e.ts }?.take(30) ?: it.events,
                summary = (sm as? HubResult.Ok)?.let { r -> runCatching { json.decodeFromJsonElement<DaySummary>(r.value) }.getOrNull() } ?: it.summary,
            )
        }
    }

    /** Runs a command on the clinic PC and shows a one-line result. */
    fun run(cmd: String, args: JsonObject = JsonObject(emptyMap())) {
        val center = _ui.value.center.ifEmpty { return }
        viewModelScope.launch {
            _ui.update { it.copy(busy = cmd, message = "") }
            val r = c.hub.client.command(center, cmd, args)
            val msg = when (r) {
                is HubResult.Err -> "✗ ${r.code}"
                is HubResult.Ok -> when (cmd) {
                    "ping" -> r.value.jsonObject.let { o -> "✓ v${(o["version"] as? JsonPrimitive)?.content.orEmpty()} · ${(o["clinic"] as? JsonPrimitive)?.content.orEmpty()}" }
                    "backup" -> "✓ backup"
                    else -> "✓"
                }
            }
            _ui.update { it.copy(busy = "", message = msg) }
            if (cmd != "ping") load()
        }
    }

    fun notifyTest(title: String, body: String) = run("notify", buildJsonObject { put("title", title); put("body", body) })

    class Factory(private val c: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = LinkViewModel(c) as T
    }
}
