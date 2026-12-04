package com.hasn2mr.caredesk.admin.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.hasn2mr.caredesk.admin.AppContainer
import com.hasn2mr.caredesk.admin.data.DayData
import com.hasn2mr.caredesk.admin.data.HubResult
import com.hasn2mr.caredesk.admin.data.ManagerRepo
import com.hasn2mr.caredesk.admin.data.MonthData
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.time.LocalDate

data class ManagerUi(val loading: Boolean = true, val error: String = "", val day: DayData? = null, val month: MonthData? = null, val date: String = LocalDate.now().toString(), val ym: String = LocalDate.now().toString().take(7))

/** One shared state for Home + Calendar: the selected day/month of the manager's own centre, refreshed every 30 s while open. */
class ManagerViewModel(private val c: AppContainer) : ViewModel() {
    val repo = ManagerRepo(c.hub)
    private val _ui = MutableStateFlow(ManagerUi())
    val ui: StateFlow<ManagerUi> = _ui

    init { viewModelScope.launch { while (isActive) { refresh(); delay(30_000) } } }

    fun select(date: String) { _ui.update { it.copy(date = date, ym = date.take(7)) }; viewModelScope.launch { refresh() } }
    fun month(ym: String) { _ui.update { it.copy(ym = ym) }; viewModelScope.launch { refresh() } }
    fun reload() { viewModelScope.launch { refresh() } }

    private suspend fun refresh() {
        val s = _ui.value
        val d = repo.get<DayData>("day", mapOf("date" to s.date))
        val m = repo.get<MonthData>("month", mapOf("ym" to s.ym))
        _ui.update {
            it.copy(loading = false, error = (d as? HubResult.Err)?.code.orEmpty(), day = (d as? HubResult.Ok)?.value ?: it.day, month = (m as? HubResult.Ok)?.value ?: it.month)
        }
    }

    class Factory(private val c: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST") override fun <T : ViewModel> create(modelClass: Class<T>): T = ManagerViewModel(c) as T
    }
}
