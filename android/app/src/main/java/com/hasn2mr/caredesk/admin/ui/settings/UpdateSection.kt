package com.hasn2mr.caredesk.admin.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hasn2mr.caredesk.admin.AppContainer
import com.hasn2mr.caredesk.admin.BuildConfig
import com.hasn2mr.caredesk.admin.R
import com.hasn2mr.caredesk.admin.data.UpdateInfo
import com.hasn2mr.caredesk.admin.data.UpdateState
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.pressable

@Composable
private fun errorText(code: String): String = when {
    code == "OFFLINE" -> stringResource(R.string.upd_err_offline)
    code == "RATE_LIMIT" -> stringResource(R.string.upd_err_limit)
    code == "NO_INSTALLER" -> stringResource(R.string.upd_err_installer)
    else -> stringResource(R.string.upd_err_other, code)
}

@Composable
private fun versionText(i: UpdateInfo) = stringResource(R.string.upd_available, i.version) + if (i.prerelease) " · " + stringResource(R.string.upd_beta) else ""

/** Settings rows: installed version, the current state in one line, and the one action that fits that state. */
@Composable
fun UpdateSection(c: AppContainer) {
    val cs = MaterialTheme.colorScheme
    val st by c.updates.state.collectAsStateWithLifecycle()
    Row(Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.upd_version), style = MaterialTheme.typography.bodyMedium, color = cs.onSurface, modifier = Modifier.weight(1f))
        Text(BuildConfig.VERSION_NAME, style = MaterialTheme.typography.bodyMedium, color = cs.onSurfaceVariant)
    }
    val status = when (val s = st) {
        UpdateState.Checking -> stringResource(R.string.upd_checking)
        UpdateState.UpToDate -> stringResource(R.string.upd_latest)
        is UpdateState.Available -> versionText(s.info)
        is UpdateState.Downloading -> stringResource(R.string.upd_downloading, s.percent)
        is UpdateState.NeedsPermission -> stringResource(R.string.upd_allow)
        is UpdateState.Failed -> errorText(s.code)
        UpdateState.Idle -> null
    }
    if (status != null) Text(status, style = MaterialTheme.typography.bodySmall, color = if (st is UpdateState.Failed) cs.error else cs.onSurfaceVariant)
    val busy = st is UpdateState.Checking || st is UpdateState.Downloading
    when (st) {
        is UpdateState.Available, is UpdateState.NeedsPermission -> ActionButton(stringResource(R.string.upd_install), true) { c.updates.install() }
        is UpdateState.Failed -> ActionButton(stringResource(R.string.upd_check), false) { c.updates.check() }
        else -> if (!busy) ActionButton(stringResource(R.string.upd_check), false) { c.updates.check() }
    }
}

@Composable
private fun ActionButton(label: String, primary: Boolean, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Text(
        label, textAlign = TextAlign.Center, style = MaterialTheme.typography.labelLarge,
        color = if (primary) cs.onPrimary else cs.onSurface,
        modifier = Modifier.fillMaxWidth()
            .background(if (primary) cs.primary else cs.onSurface.copy(alpha = 0.07f), RoundedCornerShape(Grid.chip))
            .pressable(onClick).padding(vertical = Grid.gap),
    )
}

/** One prompt per launch when a newer build exists; the Settings page keeps offering it afterwards. */
@Composable
fun UpdatePrompt(c: AppContainer) {
    val st by c.updates.state.collectAsStateWithLifecycle()
    var hidden by remember { mutableStateOf(false) }
    val s = st as? UpdateState.Available ?: return
    if (hidden || !c.updates.promptVisible) return
    AlertDialog(
        onDismissRequest = { hidden = true; c.updates.dismissPrompt() },
        title = { Text(versionText(s.info)) },
        text = { if (s.info.notes.isNotBlank()) Text(s.info.notes.take(600), style = MaterialTheme.typography.bodySmall) },
        confirmButton = { TextButton({ hidden = true; c.updates.dismissPrompt(); c.updates.install() }) { Text(stringResource(R.string.upd_install)) } },
        dismissButton = { TextButton({ hidden = true; c.updates.dismissPrompt() }) { Text(stringResource(R.string.upd_later)) } },
    )
}
