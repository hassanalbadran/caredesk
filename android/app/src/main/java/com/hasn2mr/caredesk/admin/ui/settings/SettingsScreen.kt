package com.hasn2mr.caredesk.admin.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.clip
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hasn2mr.caredesk.admin.AppContainer
import com.hasn2mr.caredesk.admin.BuildConfig
import com.hasn2mr.caredesk.admin.R
import com.hasn2mr.caredesk.admin.data.UiSettings
import com.hasn2mr.caredesk.admin.ui.theme.Grid
import com.hasn2mr.caredesk.admin.ui.theme.enter
import com.hasn2mr.caredesk.admin.ui.theme.glass
import com.hasn2mr.caredesk.admin.ui.theme.pressable
import kotlinx.coroutines.launch

/** Short labels, grouped rows, no explanations: pick a value and it applies immediately. */
@Composable
fun SettingsScreen(c: AppContainer, onBack: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val s by c.settings.flow.collectAsStateWithLifecycle(UiSettings())
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(Grid.screen), verticalArrangement = Arrangement.spacedBy(Grid.gap)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.back)) }
            Text(stringResource(R.string.settings), style = MaterialTheme.typography.headlineSmall, color = cs.onBackground)
        }
        Group(0, stringResource(R.string.set_look)) {
            Choice(stringResource(R.string.set_theme), listOf("system" to stringResource(R.string.opt_auto), "light" to stringResource(R.string.opt_light), "dark" to stringResource(R.string.opt_dark)), s.theme) { scope.launch { c.settings.setTheme(it) } }
            Choice(stringResource(R.string.set_text), listOf("0.9" to "A−", "1.0" to "A", "1.15" to "A+"), listOf(0.9f, 1.0f, 1.15f).minBy { kotlin.math.abs(it - s.fontScale) }.toString()) { scope.launch { c.settings.setFontScale(it.toFloat()) } }
            Toggle(stringResource(R.string.set_motion), s.reduceMotion) { scope.launch { c.settings.setReduceMotion(it) } }
        }
        Group(1, stringResource(R.string.set_lang)) {
            Choice(null, listOf("system" to stringResource(R.string.opt_auto), "ar" to "العربية", "en" to "English"), s.lang) { scope.launch { c.settings.setLang(it) } }
        }
        Group(2, stringResource(R.string.set_updates)) { UpdateSection(c) }
        Group(3, stringResource(R.string.set_about)) {
            Line("CareDesk", BuildConfig.VERSION_NAME)
            Line(stringResource(R.string.set_credit), "Elaph")
        }
    }
}

@Composable
private fun Group(index: Int, title: String, content: @Composable () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Column(Modifier.enter(index), verticalArrangement = Arrangement.spacedBy(Grid.unit)) {
        Text(title, style = MaterialTheme.typography.labelLarge, color = cs.onSurfaceVariant, modifier = Modifier.padding(horizontal = Grid.unit))
        Column(Modifier.fillMaxWidth().glass().padding(Grid.gap), verticalArrangement = Arrangement.spacedBy(Grid.gap)) { content() }
    }
}

@Composable
private fun Choice(label: String?, options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit) {
    val cs = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(Grid.unit)) {
        if (label != null) Text(label, style = MaterialTheme.typography.bodyMedium, color = cs.onSurface)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Grid.unit)) {
            options.forEach { (k, name) ->
                val on = k == selected
                Text(
                    name, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    style = MaterialTheme.typography.labelLarge, color = if (on) cs.onPrimary else cs.onSurface,
                    modifier = Modifier.weight(1f)
                        .clip16().background16(if (on) cs.primary else cs.onSurface.copy(alpha = 0.07f))
                        .pressable { onPick(k) }.padding(vertical = Grid.gap),
                )
            }
        }
    }
}

@Composable
private fun Toggle(label: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
        Switch(on, onChange)
    }
}

@Composable
private fun Line(label: String, value: String) {
    val cs = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = cs.onSurface, modifier = Modifier.weight(1f))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = cs.onSurfaceVariant)
    }
}

private fun Modifier.clip16() = this.then(Modifier.clip(RoundedCornerShape(Grid.chip)))
private fun Modifier.background16(color: androidx.compose.ui.graphics.Color) = this.then(Modifier.background(color, RoundedCornerShape(Grid.chip)))
