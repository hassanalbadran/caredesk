package com.hasn2mr.caredesk.admin.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerialName
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.util.concurrent.TimeUnit

/** A release of the app on GitHub that is newer than the installed build. */
data class UpdateInfo(val version: String, val tag: String, val apkUrl: String, val size: Long, val notes: String, val prerelease: Boolean)

sealed class UpdateCheck {
    data class Available(val info: UpdateInfo) : UpdateCheck()
    object UpToDate : UpdateCheck()
    /** Local/dev builds are never offered an update. */
    object Skipped : UpdateCheck()
    data class Failed(val code: String) : UpdateCheck()
}

@Serializable private data class GhAsset(val name: String = "", val size: Long = 0, @SerialName("browser_download_url") val url: String = "")
@Serializable private data class GhRelease(
    @SerialName("tag_name") val tag: String = "",
    val body: String? = null,
    val draft: Boolean = false,
    val prerelease: Boolean = false,
    val assets: List<GhAsset> = emptyList(),
)

/** Version strings look like `1.4.2` or `1.4.2-beta.1`; a build without a pre-release suffix outranks the same numbers with one. */
object Versions {
    private val rx = Regex("""^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.\-]+))?$""")

    data class Parsed(val nums: List<Int>, val pre: String?)

    fun parse(v: String): Parsed? {
        val m = rx.matchEntire(v.trim()) ?: return null
        return Parsed(m.groupValues[1].split('.').map { it.toIntOrNull() ?: return null }, m.groupValues[2].ifEmpty { null })
    }

    /** > 0 when [a] is newer than [b]; unparseable input compares as equal so it can never trigger an update. */
    fun compare(a: String, b: String): Int {
        val x = parse(a) ?: return 0
        val y = parse(b) ?: return 0
        for (i in 0 until maxOf(x.nums.size, y.nums.size)) {
            val d = (x.nums.getOrElse(i) { 0 }).compareTo(y.nums.getOrElse(i) { 0 })
            if (d != 0) return d
        }
        return when {
            x.pre == y.pre -> 0
            x.pre == null -> 1
            y.pre == null -> -1
            else -> comparePre(x.pre, y.pre)
        }
    }

    private fun comparePre(a: String, b: String): Int {
        val p = a.split('.', '-'); val q = b.split('.', '-')
        for (i in 0 until maxOf(p.size, q.size)) {
            val s = p.getOrNull(i) ?: return -1
            val t = q.getOrNull(i) ?: return 1
            val n = s.toIntOrNull(); val m = t.toIntOrNull()
            val d = if (n != null && m != null) n.compareTo(m) else s.compareTo(t)
            if (d != 0) return d
        }
        return 0
    }

    fun isPre(v: String) = parse(v)?.pre != null
}

/**
 * Looks for a newer APK among the GitHub releases tagged `<prefix><version>` (e.g. `android-v1.3.0`).
 * Stable installs only see stable releases; a beta install also sees betas. Never throws.
 */
class UpdateChecker(
    private val repo: String,
    private val tagPrefix: String,
    private val apiBase: String = "https://api.github.com",
    private val http: OkHttpClient = OkHttpClient.Builder().connectTimeout(10, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).build(),
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    suspend fun check(current: String): UpdateCheck = withContext(Dispatchers.IO) {
        val cur = Versions.parse(current)
        if (cur == null || cur.pre == "dev" || repo.isBlank()) return@withContext UpdateCheck.Skipped
        val body = try {
            val req = Request.Builder().url("$apiBase/repos/$repo/releases?per_page=30")
                .header("Accept", "application/vnd.github+json").header("User-Agent", "CareDesk-Admin").build()
            http.newCall(req).execute().use { r ->
                if (r.code == 403 || r.code == 429) return@withContext UpdateCheck.Failed("RATE_LIMIT")
                if (!r.isSuccessful) return@withContext UpdateCheck.Failed("HTTP_${r.code}")
                r.body?.string().orEmpty()
            }
        } catch (_: IOException) { return@withContext UpdateCheck.Failed("OFFLINE") }

        val list = try { json.decodeFromString<List<GhRelease>>(body) } catch (_: Exception) { return@withContext UpdateCheck.Failed("BAD_RESPONSE") }
        val wantPre = cur.pre != null
        val best = list.asSequence()
            .filter { !it.draft && it.tag.startsWith(tagPrefix) }
            .filter { wantPre || !(it.prerelease || Versions.isPre(it.tag.removePrefix(tagPrefix))) }
            .mapNotNull { r ->
                val apk = r.assets.filter { it.name.endsWith(".apk", true) && it.url.isNotBlank() }
                    .let { a -> a.firstOrNull { it.name.startsWith("CareDesk", true) } ?: a.firstOrNull() } ?: return@mapNotNull null
                val v = r.tag.removePrefix(tagPrefix)
                if (Versions.parse(v) == null) null else Triple(v, r, apk)
            }
            .maxWithOrNull(Comparator { a, b -> Versions.compare(a.first, b.first) })
            ?: return@withContext UpdateCheck.UpToDate
        if (Versions.compare(best.first, current) <= 0) UpdateCheck.UpToDate
        else UpdateCheck.Available(UpdateInfo(best.first, best.second.tag, best.third.url, best.third.size, best.second.body.orEmpty().trim(), best.second.prerelease))
    }
}
