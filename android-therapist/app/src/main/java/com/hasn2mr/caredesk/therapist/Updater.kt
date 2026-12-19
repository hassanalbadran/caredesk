package com.hasn2mr.caredesk.therapist

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Self-update from this repository's GitHub releases: look for a newer release of this app, download its APK in the background
 * and hand it to the system installer. Android always asks the person to confirm the install, and only accepts an APK signed with the same key.
 */
object Updater {
    class Info(val version: String, val apkUrl: String, val size: Long)

    private fun nums(v: String): List<Int> = v.trim().removePrefix("v").substringBefore('-').split('.').map { it.toIntOrNull() ?: 0 }

    /** True when [a] is a higher version than [b] (1.10.0 > 1.9.0). */
    fun newer(a: String, b: String): Boolean {
        val x = nums(a); val y = nums(b)
        for (i in 0 until maxOf(x.size, y.size)) {
            val d = x.getOrElse(i) { 0 }.compareTo(y.getOrElse(i) { 0 })
            if (d != 0) return d > 0
        }
        return false
    }

    /** The newest stable release of THIS app that is newer than [current]; null when up to date. Throws when GitHub cannot be reached. */
    suspend fun check(current: String): Info? = withContext(Dispatchers.IO) {
        val c = URL("https://api.github.com/repos/" + BuildConfig.GITHUB_REPO + "/releases?per_page=30").openConnection() as HttpURLConnection
        c.connectTimeout = 15000; c.readTimeout = 20000
        c.setRequestProperty("Accept", "application/vnd.github+json"); c.setRequestProperty("User-Agent", "caredesk-app")
        val body = try { if (c.responseCode != 200) throw java.io.IOException("HTTP " + c.responseCode); c.inputStream.bufferedReader().readText() } finally { c.disconnect() }
        val list = JSONArray(body)
        var best: Info? = null
        for (i in 0 until list.length()) {
            val r = list.getJSONObject(i)
            val tag = r.optString("tag_name")
            if (!tag.startsWith(BuildConfig.TAG_PREFIX) || r.optBoolean("draft") || r.optBoolean("prerelease")) continue
            val ver = tag.removePrefix(BuildConfig.TAG_PREFIX)
            if (!newer(ver, current) || (best != null && !newer(ver, best.version))) continue
            val assets = r.optJSONArray("assets") ?: continue
            for (k in 0 until assets.length()) {
                val a = assets.getJSONObject(k)
                if (a.optString("name").endsWith(".apk")) { best = Info(ver, a.optString("browser_download_url"), a.optLong("size")); break }
            }
        }
        best
    }

    private fun file(ctx: Context, info: Info) = File(File(ctx.cacheDir, "updates").apply { mkdirs() }, "update-" + info.version + ".apk")

    /** Downloads the APK (kept for the next try when it is already complete). */
    suspend fun download(ctx: Context, info: Info, onPercent: (Int) -> Unit): File = withContext(Dispatchers.IO) {
        val f = file(ctx, info)
        if (f.isFile && (info.size <= 0 || f.length() == info.size)) return@withContext f
        File(ctx.cacheDir, "updates").listFiles()?.forEach { if (it != f) it.delete() }
        val c = URL(info.apkUrl).openConnection() as HttpURLConnection
        c.connectTimeout = 15000; c.readTimeout = 30000; c.setRequestProperty("User-Agent", "caredesk-app")
        try {
            if (c.responseCode != 200) throw java.io.IOException("HTTP " + c.responseCode)
            val total = if (info.size > 0) info.size else c.contentLengthLong
            val tmp = File(f.path + ".part")
            c.inputStream.use { input -> tmp.outputStream().use { out ->
                val buf = ByteArray(64 * 1024); var done = 0L; var last = -1
                while (true) {
                    val n = input.read(buf); if (n < 0) break
                    out.write(buf, 0, n); done += n
                    if (total > 0) { val p = (done * 100 / total).toInt(); if (p != last) { last = p; onPercent(p) } }
                }
            } }
            if (info.size > 0 && tmp.length() != info.size) { tmp.delete(); throw java.io.IOException("size") }
            if (!tmp.renameTo(f)) throw java.io.IOException("rename")
        } finally { c.disconnect() }
        f
    }

    /** Opens the system installer. Returns false when Android first needs the person to allow installs from this app (its settings screen is opened). */
    fun install(ctx: Context, apk: File): Boolean {
        if (Build.VERSION.SDK_INT >= 26 && !ctx.packageManager.canRequestPackageInstalls()) {
            ctx.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return false
        }
        val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".updates", apk)
        ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }
}

/** What the update banner shows. */
class UpdateUi {
    var info by mutableStateOf<Updater.Info?>(null)
    var percent by mutableIntStateOf(-1)        // 0..100 while downloading, -1 otherwise
    var ready by mutableStateOf<File?>(null)    // downloaded and waiting for the person to confirm the install
    var failed by mutableStateOf(false)
    var checking by mutableStateOf(false)
}
