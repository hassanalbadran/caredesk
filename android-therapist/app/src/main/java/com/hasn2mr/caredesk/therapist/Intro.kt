package com.hasn2mr.caredesk.therapist

import android.graphics.Paint
import android.graphics.Typeface
import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/** Plays the opening animation once per app process. */
object IntroGate { @Volatile var played = false }

private fun seg(t: Float, a: Float, b: Float): Float = ((t - a) / (b - a)).coerceIn(0f, 1f)
private fun easeOut(x: Float): Float { val k = 1f - x; return 1f - k * k * k }
private fun easeIn(x: Float): Float = x * x * x
private fun easeInOut(x: Float): Float = if (x < 0.5f) 4f * x * x * x else 1f - Math.pow((-2.0 * x + 2.0), 3.0).toFloat() / 2f

private fun lin(x1: Float, y1: Float, x2: Float, y2: Float, vararg st: Pair<Float, Color>) =
    Brush.linearGradient(*st, start = Offset(x1, y1), end = Offset(x2, y2))

private fun c(hex: Long, a: Float = 1f) = Color(hex).copy(alpha = a)

private class Art {
    val tab = PathParser().parsePathString("M380,210 C380,192 394,180 412,180 L588,180 C606,180 620,192 620,210 L620,240 L380,240 Z").toPath()
    val pocket = PathParser().parsePathString("M205,375 L355,375 C385,375 405,428 500,428 C595,428 615,375 645,375 L795,375 L795,675 C795,745 745,795 675,795 L325,795 C255,795 205,745 205,675 Z").toPath()
    val rim = PathParser().parsePathString("M205,375 L355,375 C385,375 405,428 500,428 C595,428 615,375 645,375 L795,375").toPath()
    val pulse = PathParser().parsePathString("M560,335 H600 L615,300 L635,372 L652,285 L670,335 H740").toPath()
    val wireL = PathParser().parsePathString("M605,420 C605,392 650,408 650,382").toPath()
    val wireR = PathParser().parsePathString("M695,420 C695,392 650,408 650,382").toPath()
    val check = PathParser().parsePathString("M267,286 L272,292 L281,280").toPath()
    val folder = Brush.verticalGradient(listOf(c(0xFF222C37), c(0xFF141B23)), startY = 215f, endY = 795f)
    val paper = Brush.verticalGradient(listOf(c(0xFFFFFFFF), c(0xFFDDE3EA)), startY = 245f, endY = 555f)
    val metal = lin(330f, 223f, 670f, 507f, 0f to c(0xFF7A8794), .45f to c(0xFF333C46), 1f to c(0xFF181E24))
    val bezel = lin(370f, 235f, 630f, 495f, 0f to c(0xFFA3AEBA), .5f to c(0xFF434D59), 1f to c(0xFF1D242B))
    val dial = lin(410f, 320f, 590f, 420f, 0f to c(0xFF3A444E), 1f to c(0xFF1C2229))
    val pocketB = Brush.verticalGradient(listOf(c(0xFF4A5868, .97f), c(0xFF1E2733, .99f), c(0xFF0E141A)), startY = 375f, endY = 795f)
    val rimB = lin(205f, 0f, 795f, 0f, 0f to c(0xFF7B8A9B, .6f), .5f to c(0xFFC3CFDB, .9f), 1f to c(0xFF7B8A9B, .6f))
}

private fun DrawScope.line(b: Color, x1: Float, y1: Float, x2: Float, y2: Float, w: Float) =
    drawLine(b, Offset(x1, y1), Offset(x2, y2), strokeWidth = w, cap = StrokeCap.Round)

private fun DrawScope.rr(b: Brush, x: Float, y: Float, w: Float, h: Float, r: Float) =
    drawRoundRect(b, Offset(x, y), androidx.compose.ui.geometry.Size(w, h), CornerRadius(r))

private fun DrawScope.rrStroke(col: Color, x: Float, y: Float, w: Float, h: Float, r: Float, sw: Float) =
    drawRoundRect(col, Offset(x, y), androidx.compose.ui.geometry.Size(w, h), CornerRadius(r), style = Stroke(sw))

private fun DrawScope.rrFill(col: Color, x: Float, y: Float, w: Float, h: Float, r: Float) =
    drawRoundRect(col, Offset(x, y), androidx.compose.ui.geometry.Size(w, h), CornerRadius(r))

private fun DrawScope.ring(b: Brush, cx: Float, cy: Float, r: Float, sw: Float) = drawCircle(b, r, Offset(cx, cy), style = Stroke(sw))

/** The folder artwork in a 1000 x 1000 space. Everything that animates is a parameter, the final pose equals the launcher icon. */
private fun DrawScope.drawArt(
    a: Art, papersDy: Float, watchDy: Float, sweepDeg: Float, minuteRot: Float, pocketDy: Float, pocketAlpha: Float, textAlpha: Float,
) {
    drawPath(a.tab, c(0xFFE6EBEF))
    rr(a.folder, 205f, 215f, 590f, 580f, 120f)

    // left paper: checklist
    withTransform({ translate(0f, papersDy); rotate(-7f, Offset(360f, 400f)) }) {
        rr(a.paper, 235f, 245f, 230f, 310f, 16f)
        var y = 275f
        repeat(6) {
            rrStroke(c(0xFF8E99A4), 262f, y, 22f, 22f, 4f, 3f)
            line(c(0xFFA6B0BA), 298f, y + 11f, 365f, y + 11f, 3.5f)
            y += 37f
        }
        drawPath(a.check, c(0xFF3B4652), style = Stroke(3.4f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
    // right paper: pulse line and electrode pads
    withTransform({ translate(0f, papersDy); rotate(7f, Offset(640f, 400f)) }) {
        rr(a.paper, 535f, 245f, 230f, 310f, 16f)
        drawPath(a.pulse, c(0xFF3B4652), style = Stroke(4.2f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        for (cx in listOf(605f, 695f)) {
            drawCircle(c(0xFFD5DCE3), 32f, Offset(cx, 452f))
            drawCircle(c(0xFF8E99A4), 32f, Offset(cx, 452f), style = Stroke(3f))
            drawCircle(c(0xFF8E99A4), 9f, Offset(cx, 452f))
        }
        drawPath(a.wireL, c(0xFF6F7C89), style = Stroke(3.2f, cap = StrokeCap.Round))
        drawPath(a.wireR, c(0xFF6F7C89), style = Stroke(3.2f, cap = StrokeCap.Round))
    }

    // stopwatch
    withTransform({ translate(0f, watchDy) }) {
        ring(a.bezel, 500f, 182f, 34f, 9f)
        drawRect(a.metal, Offset(491f, 206f), androidx.compose.ui.geometry.Size(18f, 22f))
        rr(a.bezel, 482f, 196f, 36f, 14f, 4f)
        for (ang in listOf(-34f, 34f)) rotate(ang, Offset(500f, 365f)) {
            drawRect(a.metal, Offset(492f, 205f), androidx.compose.ui.geometry.Size(16f, 22f))
            rr(a.bezel, 484f, 193f, 32f, 14f, 4f)
        }
        drawCircle(a.metal, 142f, Offset(500f, 365f))
        ring(a.bezel, 500f, 365f, 130f, 12f)
        drawCircle(a.dial, 120f, Offset(500f, 365f))
        for (deg in 0 until 360 step 10) {
            val major = deg % 30 == 0
            val r1 = if (major) 97f else 101f
            val r2 = if (major) 113f else 111f
            val rad = Math.toRadians(deg - 90.0)
            line(if (major) c(0xFFD2DAE2) else c(0xFF9AA5B1), 500f + r1 * cos(rad).toFloat(), 365f + r1 * sin(rad).toFloat(), 500f + r2 * cos(rad).toFloat(), 365f + r2 * sin(rad).toFloat(), if (major) 3f else 1.6f)
        }
        drawCircle(c(0xFF181E24), 28f, Offset(500f, 312f))
        drawCircle(c(0xFF788490), 28f, Offset(500f, 312f), style = Stroke(2f))
        rotate(sweepDeg, Offset(500f, 312f)) { line(c(0xFFE2E8F0), 500f, 312f, 500f, 292f, 2.4f) }
        drawCircle(c(0xFFE2E8F0), 4f, Offset(500f, 312f))
        line(c(0xFFCBD5E1), 500f, 365f, 435f, 345f, 5.5f)
        rotate(minuteRot, Offset(500f, 365f)) { line(c(0xFFF8FAFC), 500f, 365f, 555f, 305f, 4f) }
        rotate(sweepDeg, Offset(500f, 365f)) { line(c(0xFF94A3B8), 485f, 382f, 555f, 392f, 2.2f) }
        drawCircle(c(0xFFE2E8F0), 8f, Offset(500f, 365f))
        drawCircle(c(0xFF1E2733), 3.5f, Offset(500f, 365f))
    }

    // front pocket and the name on it
    withTransform({ translate(0f, pocketDy) }) {
        drawPath(a.pocket, a.pocketB, alpha = pocketAlpha)
        drawPath(a.rim, a.rimB, alpha = pocketAlpha, style = Stroke(3f))
        if (textAlpha > 0.01f) drawIntoCanvas { cv ->
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.textAlign = Paint.Align.CENTER
            p.typeface = Typeface.SERIF
            p.color = android.graphics.Color.argb((textAlpha * 255).toInt(), 0xE8, 0xED, 0xF2)
            p.textSize = 104f
            cv.nativeCanvas.drawText("CareDesk", 500f, 610f, p)
            p.typeface = Typeface.DEFAULT
            p.textSize = 42f
            p.color = android.graphics.Color.argb((textAlpha * 190).toInt(), 0x9A, 0xA5, 0xB1)
            cv.nativeCanvas.drawText("للمعالجين", 500f, 690f, p)
        }
    }
}

/** The logo (final pose of the folder) for the sign-in screen. */
@Composable
fun BrandMark(modifier: Modifier) {
    val art = remember { Art() }
    Canvas(modifier) {
        val s = min(size.width, size.height) / 660f
        withTransform({ translate(size.width / 2f - 500f * s, size.height / 2f - 470f * s); scale(s, s, Offset.Zero) }) {
            drawArt(art, 0f, 0f, 0f, 0f, 0f, 1f, 0f)
        }
    }
}

/**
 * Opening animation (about 1.9 s, tap to skip): papers and the stopwatch rise out of the folder, the hand sweeps once,
 * then the pocket opens downward and the view travels into the app. Skipped when the system animations are switched off.
 * Brand moment, so it keeps its own timing instead of the 100-300 ms used for interface chrome.
 */
@Composable
fun FolderIntro(onDone: () -> Unit) {
    val ctx = LocalContext.current
    val art = remember { Art() }
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        val scale = try { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) } catch (e: Exception) { 1f }
        if (scale == 0f) { onDone(); return@LaunchedEffect }
        t.animateTo(1f, tween(1900, easing = LinearEasing))
        onDone()
    }
    val v = t.value
    val fade = easeIn(seg(v, 0.86f, 1f))
    Canvas(
        Modifier.fillMaxSize().graphicsLayer { alpha = 1f - fade }.pointerInput(Unit) { detectTapGestures { onDone() } },
    ) {
        drawRect(Brush.verticalGradient(listOf(Ink.Top, Ink.Bottom)))
        val s = size.width * 0.00112f
        val cy = size.height * 0.46f
        val centre = Offset(size.width / 2f, cy)
        val zoom = 1f + 0.9f * easeIn(seg(v, 0.72f, 1f))
        val papers = easeOut(seg(v, 0.05f, 0.38f))
        val watch = easeOut(seg(v, 0.12f, 0.46f))
        val sweep = 360f * easeInOut(seg(v, 0.40f, 0.78f))
        val minute = (1f - easeOut(seg(v, 0.35f, 0.7f))) * -150f
        val open = easeIn(seg(v, 0.66f, 0.92f))
        val text = easeOut(seg(v, 0.30f, 0.50f)) * (1f - seg(v, 0.62f, 0.76f))
        withTransform({ scale(zoom, zoom, centre); translate(centre.x - 500f * s, centre.y - 470f * s); scale(s, s, Offset.Zero) }) {
            drawArt(art, (1f - papers) * 170f, (1f - watch) * 230f, sweep, minute, open * 330f, 1f - open, text)
        }
    }
}
