package com.hasn2mr.caredesk.therapist

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen

class MainActivity : ComponentActivity() {
    private val vm: AppVm by viewModels()

    private val askNotif = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        Notify.channels(this)
        if (Build.VERSION.SDK_INT >= 33 && !Notify.canPost(this)) askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)
        setContent { App(vm) }
    }

    override fun onStart() {
        super.onStart()
        vm.foreground = true
        Push.appOpen = true
        vm.onResume()
    }

    override fun onStop() {
        vm.foreground = false
        Push.appOpen = false
        super.onStop()
    }
}
