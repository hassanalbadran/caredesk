package com.hasn2mr.caredesk.admin.ui.theme

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** One 8dp grid for every screen: padding 16, gap 12, card radius 24. Keep new layouts on these values. */
object Grid {
    val unit = 8.dp
    val screen = 16.dp
    val gap = 12.dp
    val card = 24.dp
    val chip = 16.dp
}

/** Soft living backdrop: two slow-drifting colour glows under the glass cards (static when reduce-motion is on). */
@Composable
fun GlassBackground(content: @Composable BoxScope.() -> Unit) {
    val cs = MaterialTheme.colorScheme
    val dark = cs.background.luminance() < 0.5f
    val reduce = LocalReduceMotion.current
    val t = rememberInfiniteTransition(label = "bg")
    val p by t.animateFloat(0f, 1f, infiniteRepeatable(tween(20000, easing = LinearEasing), RepeatMode.Reverse), label = "p")
    val k = if (reduce) 0f else p
    Box(
        Modifier.fillMaxSize().background(cs.background).drawBehind {
            drawRect(Brush.radialGradient(listOf(cs.primary.copy(alpha = if (dark) 0.26f else 0.20f), Color.Transparent), Offset(size.width * (0.12f + 0.25f * k), size.height * (0.08f + 0.06f * k)), size.width * 0.95f))
            drawRect(Brush.radialGradient(listOf(cs.tertiary.copy(alpha = if (dark) 0.12f else 0.14f), Color.Transparent), Offset(size.width * (0.92f - 0.25f * k), size.height * (0.78f + 0.08f * k)), size.width * 0.85f))
        },
        content = content,
    )
}

/** Frosted-glass surface: translucent fill, bright rim light on the top-left edge, smooth corners. */
@Composable
@Suppress("UNUSED_PARAMETER")
fun Modifier.glass(shape: Shape = RoundedCornerShape(Grid.card), elevation: Dp = 0.dp): Modifier {
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val top = if (dark) Color.White.copy(alpha = 0.09f) else Color.White.copy(alpha = 0.70f)
    val bottom = if (dark) Color.White.copy(alpha = 0.04f) else Color.White.copy(alpha = 0.42f)
    return this
        .clip(shape)
        .background(Brush.verticalGradient(listOf(top, bottom)), shape)
        .border(1.dp, Brush.linearGradient(listOf(Color.White.copy(alpha = if (dark) 0.26f else 0.95f), Color.White.copy(alpha = if (dark) 0.04f else 0.25f))), shape)
}

/** Existing screens call neo(); it now draws the glass look so the whole app changes together. */
@Composable
fun Modifier.neo(shape: Shape = RoundedCornerShape(Grid.card), elevation: Dp = 0.dp): Modifier = glass(shape, elevation)

/** Staggered rise-and-fade when a block first appears. */
@Composable
fun Modifier.enter(index: Int = 0): Modifier {
    val reduce = LocalReduceMotion.current
    var shown by remember { mutableStateOf(reduce) }
    LaunchedEffect(Unit) { delay(index * 60L); shown = true }
    val a by animateFloatAsState(if (shown) 1f else 0f, tween(420), label = "enter")
    return this.graphicsLayer { alpha = a; translationY = (1f - a) * 24.dp.toPx() }
}

/** Click with a small springy press-in instead of a ripple. */
@Composable
fun Modifier.pressable(onClick: () -> Unit): Modifier {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val s by animateFloatAsState(if (pressed) 0.97f else 1f, spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium), label = "press")
    return this.graphicsLayer { scaleX = s; scaleY = s }.clickable(interactionSource = src, indication = null, onClick = onClick)
}

/** A hint shown once: slides in, stays ~4 s, slides out, never again ([onDone] stores that it was seen). */
@Composable
fun OneTimeTip(text: String, seen: Boolean, onDone: () -> Unit, modifier: Modifier = Modifier) {
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(seen) {
        if (!seen) { delay(900); visible = true; delay(4200); visible = false; delay(450); onDone() }
    }
    AnimatedVisibility(visible, modifier, enter = fadeIn() + slideInVertically { -it / 2 }, exit = fadeOut() + slideOutVertically { -it / 2 }) {
        Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.glass(RoundedCornerShape(Grid.chip)).padding(horizontal = Grid.screen, vertical = Grid.unit * 1.25f))
    }
}
