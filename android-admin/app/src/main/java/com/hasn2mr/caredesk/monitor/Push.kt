package com.hasn2mr.caredesk.monitor

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** Push while the app is closed: this phone's FCM token is given to the hub, which sends clinic alerts (offline, errors) to it. */
object Push {
    @Volatile var appOpen = false

    fun sync(ctx: Context, key: String) {
        try {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { t -> register(ctx, key, t) }
        } catch (e: Exception) { /* push is best effort */ }
    }

    fun register(ctx: Context, key: String, fcm: String) {
        val app = ctx.applicationContext
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val st = Store(app)
                if (st.pushSig == fcm) return@launch
                Api.registerPush(key, fcm)
                st.pushSig = fcm
            } catch (e: Exception) { /* tried again at the next start */ }
        }
    }
}

class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        val k = Store(this).key ?: return
        Push.register(applicationContext, k, token)
    }

    override fun onMessageReceived(msg: RemoteMessage) {
        val st = Store(this)
        if (st.key == null || !st.alerts || Push.appOpen) return
        val title = msg.data["title"] ?: return
        val body = msg.data["body"].orEmpty()
        Notify.channels(this)
        Notify.alert(this, 4000 + (body.hashCode() and 0x3ff), title, body)
    }
}
