package com.hasn2mr.caredesk.admin.data

import android.app.Application
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.hasn2mr.caredesk.admin.BuildConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

sealed class UpdateState {
    object Idle : UpdateState()
    object Checking : UpdateState()
    object UpToDate : UpdateState()
    data class Available(val info: UpdateInfo) : UpdateState()
    data class Downloading(val info: UpdateInfo, val percent: Int) : UpdateState()
    /** The APK is downloaded; Android must first be told that this app may install packages. */
    data class NeedsPermission(val info: UpdateInfo) : UpdateState()
    data class Failed(val code: String) : UpdateState()
}

/**
 * Self-update from GitHub Releases: check -> download the APK -> hand it to the system installer.
 * Android always asks the person to confirm the install; the signature must match the installed build.
 */
class UpdateManager(
    private val app: Application,
    private val checker: UpdateChecker = UpdateChecker(BuildConfig.GITHUB_REPO, BuildConfig.RELEASE_TAG_PREFIX),
    private val current: String = BuildConfig.VERSION_NAME,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val _state = MutableStateFlow<UpdateState>(UpdateState.Idle)
    val state: StateFlow<UpdateState> = _state.asStateFlow()
    private var job: Job? = null
    private var dismissed = false
    private val http = OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(60, TimeUnit.SECONDS).build()

    /** True once per launch for the "update available" prompt; Settings always shows the state regardless. */
    val promptVisible: Boolean get() = !dismissed && _state.value is UpdateState.Available
    fun dismissPrompt() { dismissed = true }

    fun check(silent: Boolean = false) {
        if (job?.isActive == true) return
        val s = _state.value
        if (s is UpdateState.Downloading || s is UpdateState.NeedsPermission) return
        if (!silent) _state.value = UpdateState.Checking
        job = scope.launch {
            _state.value = when (val r = checker.check(current)) {
                is UpdateCheck.Available -> UpdateState.Available(r.info)
                UpdateCheck.UpToDate -> UpdateState.UpToDate
                UpdateCheck.Skipped -> UpdateState.Idle
                is UpdateCheck.Failed -> if (silent) UpdateState.Idle else UpdateState.Failed(r.code)
            }
        }
    }

    /** Downloads (if needed) and installs; call again after the permission screen if [UpdateState.NeedsPermission]. */
    fun install() {
        val info = when (val s = _state.value) {
            is UpdateState.Available -> s.info
            is UpdateState.NeedsPermission -> s.info
            is UpdateState.Failed -> return check()
            else -> return
        }
        if (job?.isActive == true) return
        job = scope.launch {
            val file = apkFile(info)
            if (!file.isFile || (info.size > 0 && file.length() != info.size)) {
                _state.value = UpdateState.Downloading(info, 0)
                val err = withContext(Dispatchers.IO) { download(info, file) }
                if (err != null) { _state.value = UpdateState.Failed(err); return@launch }
            }
            launchInstaller(info, file)
        }
    }

    private fun launchInstaller(info: UpdateInfo, file: File) {
        if (Build.VERSION.SDK_INT >= 26 && !app.packageManager.canRequestPackageInstalls()) {
            _state.value = UpdateState.NeedsPermission(info)
            app.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${app.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return
        }
        val uri = FileProvider.getUriForFile(app, "${app.packageName}.updates", file)
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        try { app.startActivity(i); _state.value = UpdateState.Available(info) }
        catch (_: Exception) { _state.value = UpdateState.Failed("NO_INSTALLER") }
    }

    private fun apkFile(info: UpdateInfo): File = File(File(app.cacheDir, "updates").apply { mkdirs() }, "CareDesk-${info.version}.apk")

    /** Returns null on success, otherwise an error code. Partial files are never left under the final name. */
    private fun download(info: UpdateInfo, target: File): String? {
        target.parentFile?.listFiles()?.forEach { if (it != target) it.delete() }
        val part = File(target.path + ".part")
        return try {
            http.newCall(Request.Builder().url(info.apkUrl).header("User-Agent", "CareDesk-Admin").build()).execute().use { r ->
                val body = r.body
                if (!r.isSuccessful || body == null) return "HTTP_${r.code}"
                val total = body.contentLength().takeIf { it > 0 } ?: info.size
                var done = 0L; var last = -1
                body.byteStream().use { ins -> part.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = ins.read(buf); if (n < 0) break
                        out.write(buf, 0, n); done += n
                        val pct = if (total > 0) (done * 100 / total).toInt().coerceIn(0, 99) else 0
                        if (pct != last) { last = pct; _state.value = UpdateState.Downloading(info, pct) }
                    }
                } }
                if (info.size > 0 && part.length() != info.size) { part.delete(); return "INCOMPLETE" }
            }
            if (!part.renameTo(target)) "DISK" else null
        } catch (_: IOException) { part.delete(); "OFFLINE" }
    }
}
