// Compliant Android Digital Assistant entry point (ACTION_ASSIST & VoiceInteractionService).
// Lets the user pick MOTHER:001 / Sakhi as their Android Default Digital Assistant app in System Settings.
// Launching the assistant opens mother001://sakhi?listen=1 so Sakhi starts listening offline or online.
package org.mother001.mothernative

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.service.voice.VoiceInteractionService

internal fun launchSakhiAssistant(ctx: Context) {
  val intent = Intent(Intent.ACTION_VIEW, Uri.parse("mother001://sakhi?listen=1")).apply {
    setPackage(ctx.packageName)
    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
  }
  try {
    ctx.startActivity(intent)
  } catch (_: Exception) {
    val fallback = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
    if (fallback != null) {
      fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      ctx.startActivity(fallback)
    }
  }
}

class SakhiAssistActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    launchSakhiAssistant(this)
    finish()
  }
}

class SakhiVoiceInteractionService : VoiceInteractionService()

class SakhiVoiceInteractionSessionService : VoiceInteractionSessionService() {
  override fun onNewSession(args: Bundle?): VoiceInteractionSession = SakhiVoiceInteractionSession(this)
}

class SakhiVoiceInteractionSession(context: Context) : VoiceInteractionSession(context) {
  override fun onShow(args: Bundle?, showFlags: Int) {
    super.onShow(args, showFlags)
    launchSakhiAssistant(context)
    finish()
  }
}
