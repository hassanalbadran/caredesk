package com.hasn2mr.caredesk.therapist

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.platform.LocalLayoutDirection

// Same palette as the therapist web app (deep green on soft green), light and dark.
private val Light = lightColorScheme(
    primary = Color(0xFF235347), onPrimary = Color.White,
    primaryContainer = Color(0xFFD3E6DA), onPrimaryContainer = Color(0xFF0B2B26),
    background = Color(0xFFEEF5EF), onBackground = Color(0xFF0B2B26),
    surface = Color.White, onSurface = Color(0xFF0B2B26),
    surfaceVariant = Color(0xFFE3EEE5), onSurfaceVariant = Color(0xFF52665F),
    outline = Color(0xFFC3D6CC), error = Color(0xFFB84A4A), onError = Color.White,
)
private val Dark = darkColorScheme(
    primary = Color(0xFF8EB69B), onPrimary = Color(0xFF051F20),
    primaryContainer = Color(0xFF163832), onPrimaryContainer = Color(0xFFDAF1DE),
    background = Color(0xFF051F20), onBackground = Color(0xFFDAF1DE),
    surface = Color(0xFF0B2B26), onSurface = Color(0xFFDAF1DE),
    surfaceVariant = Color(0xFF163832), onSurfaceVariant = Color(0xFFA3BBA8),
    outline = Color(0xFF2D4B44), error = Color(0xFFE07A7A), onError = Color(0xFF051F20),
)

class Semantic(val ok: Color, val warn: Color)
val LocalSemantic = staticCompositionLocalOf { Semantic(Color(0xFF2F8A57), Color(0xFFA8741A)) }

@Composable
fun CareTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val sem = if (dark) Semantic(Color(0xFF5FC08A), Color(0xFFE0A13A)) else Semantic(Color(0xFF2F8A57), Color(0xFFA8741A))
    CompositionLocalProvider(LocalSemantic provides sem, LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
    }
}
