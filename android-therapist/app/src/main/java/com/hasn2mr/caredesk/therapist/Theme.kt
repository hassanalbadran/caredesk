package com.hasn2mr.caredesk.therapist

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.dp

// Brand colours come from the folder icon: ink-slate, silver paper and the clinic green.
object Ink {
    val Top = Color(0xFF222C37)
    val Bottom = Color(0xFF10161C)
    val Silver = Color(0xFFDCE2E8)
    val SilverDim = Color(0xFF9AA5B1)
}

private val Light = lightColorScheme(
    primary = Color(0xFF1F5A4D), onPrimary = Color.White,
    primaryContainer = Color(0xFFD3E6DA), onPrimaryContainer = Color(0xFF0B2B26),
    secondary = Color(0xFF3B4A5A), onSecondary = Color.White,
    background = Color(0xFFF1F5F3), onBackground = Color(0xFF0E1A1D),
    surface = Color.White, onSurface = Color(0xFF0E1A1D),
    surfaceVariant = Color(0xFFE6EDEA), onSurfaceVariant = Color(0xFF55676A),
    outline = Color(0xFFCAD7D1), error = Color(0xFFB84A4A), onError = Color.White,
)
private val Dark = darkColorScheme(
    primary = Color(0xFF86D0AE), onPrimary = Color(0xFF05201A),
    primaryContainer = Color(0xFF173A32), onPrimaryContainer = Color(0xFFDAF1DE),
    secondary = Color(0xFFB3C2D1), onSecondary = Color(0xFF10161C),
    background = Color(0xFF0F151B), onBackground = Color(0xFFE3EAEA),
    surface = Color(0xFF18212A), onSurface = Color(0xFFE3EAEA),
    surfaceVariant = Color(0xFF212C36), onSurfaceVariant = Color(0xFFA9B8BC),
    outline = Color(0xFF2E3B46), error = Color(0xFFE88A8A), onError = Color(0xFF1B0B0B),
)

class Semantic(val ok: Color, val warn: Color)
val LocalSemantic = staticCompositionLocalOf { Semantic(Color(0xFF2F8A57), Color(0xFFA8741A)) }

@Composable
fun CareTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val sem = if (dark) Semantic(Color(0xFF5FC08A), Color(0xFFE6A945)) else Semantic(Color(0xFF2F8A57), Color(0xFFA8741A))
    CompositionLocalProvider(LocalSemantic provides sem, LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme(
            colorScheme = if (dark) Dark else Light,
            shapes = Shapes(small = RoundedCornerShape(10.dp), medium = RoundedCornerShape(16.dp), large = RoundedCornerShape(22.dp)),
            content = content,
        )
    }
}
