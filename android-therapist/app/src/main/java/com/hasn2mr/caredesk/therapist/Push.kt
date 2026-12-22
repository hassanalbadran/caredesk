package com.hasn2mr.caredesk.therapist

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Push while the app is closed: this phone's FCM token is given to the clinic (through the therapist site) so it can reach only this therapist. */
object Push {
    @Volatile var appOpen = false

    /** Registers this phone for the chosen centre (once per token + centre). */
    fun sync(ctx: Context, userToken: String, center: String) {
        try {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { t -> register(ctx, userToken, center, t) }
        } catch (e: Exception) { /* push is best effort */ }
    }

    fun register(ctx: Context, userToken: String, center: String, fcm: String) {
        val app = ctx.applicationContext
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val st = Store(app)
                val sig = "$center|$fcm"
                if (st.pushSig == sig) return@launch
                Api.cmd(userToken, center, "pushRegister", JSONObject().put("token", fcm))
                st.pushSig = sig
            } catch (e: Exception) { /* tried again at the next start */ }
        }
    }

    /** On sign-out: stop pushes for this centre (best effort; a signed-out phone also drops them). */
    fun unregister(userToken: String, center: String) {
        try {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { t ->
                CoroutineScope(Dispatchers.IO).launch {
                    try { Api.cmd(userToken, center, "pushUnregister", JSONObject().put("token", t)) } catch (e: Exception) { /* ignore */ }
                }
            }
        } catch (e: Exception) { /* ignore */ }
    }
}

class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        val st = Store(this)
        val t = st.token
        val c = st.center
        if (t != null && c != null) Push.register(applicationContext, t, c, token)
    }

    override fun onMessageReceived(msg: RemoteMessage) {
        val st = Store(this)
        if (st.token == null || !st.alertOn || Push.appOpen) return // signed out, switched off, or the open app already shows it
        val title = msg.data["title"] ?: return
        Notify.channels(this)
        Notify.push(this, title, msg.data["body"].orEmpty())
        // keep the permanent "next patient" card in step even though the app is closed
        val t = st.token; val c = st.center
        if (t != null && c != null && st.persistent) {
            val app = applicationContext
            CoroutineScope(Dispatchers.IO).launch {
                try { val w = Parse.waiting(Api.cmd(t, c, "thWaiting")); Notify.waiting(app, w.next, w.others.size) } catch (e: Exception) { /* the old card times out by itself */ }
            }
        }
    }
}
