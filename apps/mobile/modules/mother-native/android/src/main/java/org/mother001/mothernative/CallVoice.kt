// Text to speech on the phone's own engine, with what expo-speech does not give: the list of installed voices with
// "works offline", pitch and rate per line, a reliable "finished" event (the conversation loop needs it), and call
// audio routing (earpiece / loudspeaker) for the fake call.
package org.mother001.mothernative

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import java.util.Locale

class CallVoice(private val ctx: Context, private val emit: (String, Map<String, Any?>) -> Unit) {
  private var tts: TextToSpeech? = null
  private var ready = false
  private val waiting = mutableListOf<(Boolean) -> Unit>()
  private var call = false
  private val audio get() = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  private fun withTts(fn: (Boolean) -> Unit) {
    if (ready) return fn(true)
    waiting.add(fn)
    if (tts != null) return
    tts = TextToSpeech(ctx) { status ->
      ready = status == TextToSpeech.SUCCESS
      tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
        private fun send(id: String?, type: String) = emit("onTts", mapOf("id" to (id ?: ""), "type" to type))
        override fun onStart(id: String?) = send(id, "start")
        override fun onDone(id: String?) = send(id, "done")
        @Deprecated("Deprecated in Java") override fun onError(id: String?) = send(id, "error")
        override fun onError(id: String?, errorCode: Int) = send(id, "error")
        override fun onStop(id: String?, interrupted: Boolean) = send(id, "stopped")
      })
      val l = waiting.toList(); waiting.clear(); l.forEach { it(ready) }
      if (!ready) tts = null
    }
  }

  fun voices(lang: String, done: (List<Map<String, Any?>>) -> Unit) = withTts { ok ->
    val list = if (!ok) emptyList() else try { tts?.voices.orEmpty().filter { it.locale.language == Locale(lang).language } } catch (_: Exception) { emptyList<Voice>() }
    android.util.Log.i("MotherTts", "voices $lang: " + list.joinToString { "${it.name}${if (it.isNetworkConnectionRequired) "(net)" else ""}${if (it.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) == true) "(not installed)" else ""}" })
    done(list.map { v -> mapOf("name" to v.name, "locale" to v.locale.toLanguageTag(), "quality" to v.quality, "network" to v.isNetworkConnectionRequired,
      "installed" to !(v.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) ?: false)) })
  }

  fun speak(id: String, text: String, locale: String, voice: String, rate: Double, pitch: Double, done: (Boolean) -> Unit) = withTts { ok ->
    val t = tts
    if (!ok || t == null) { emit("onTts", mapOf("id" to id, "type" to "error")); done(false); return@withTts }
    val chosen = if (voice.isEmpty()) null else try { t.voices?.firstOrNull { it.name == voice } } catch (_: Exception) { null }
    val langOk = if (chosen != null) t.setVoice(chosen) == TextToSpeech.SUCCESS else t.setLanguage(Locale.forLanguageTag(locale)) >= TextToSpeech.LANG_AVAILABLE
    if (!langOk) { emit("onTts", mapOf("id" to id, "type" to "error")); done(false); return@withTts }
    android.util.Log.i("MotherTts", "speak locale=$locale voice=${chosen?.name ?: "default"} pitch=$pitch")
    t.setSpeechRate(rate.toFloat()); t.setPitch(pitch.toFloat())
    t.setAudioAttributes(AudioAttributes.Builder().setUsage(if (call) AudioAttributes.USAGE_VOICE_COMMUNICATION else AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
    done(t.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle(), id) == TextToSpeech.SUCCESS)
  }

  fun stop() { try { tts?.stop() } catch (_: Exception) {} }

  /** "off" ends call audio; "earpiece" / "speaker" route it like a phone call. Returns the route really in use. */
  fun route(mode: String): String {
    val am = audio
    if (mode == "off") {
      if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice() else @Suppress("DEPRECATION") { am.isSpeakerphoneOn = false }
      am.mode = AudioManager.MODE_NORMAL
      call = false
      return "off"
    }
    call = true
    am.mode = AudioManager.MODE_IN_COMMUNICATION
    if (Build.VERSION.SDK_INT >= 31) {
      val want = if (mode == "speaker") AudioDeviceInfo.TYPE_BUILTIN_SPEAKER else AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
      am.availableCommunicationDevices.firstOrNull { it.type == want }?.let { am.setCommunicationDevice(it) }
      return when (am.communicationDevice?.type) { AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "speaker"; AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "earpiece"; else -> "other" }
    }
    @Suppress("DEPRECATION") run { am.isSpeakerphoneOn = mode == "speaker" }
    return mode
  }

  private var ringtone: android.media.Ringtone? = null
  /** The fake call rings like a real one: the phone's own ringtone, at the ring volume and only if the phone is not on silent. */
  fun ring(on: Boolean): Boolean {
    try { ringtone?.stop() } catch (_: Exception) {}
    ringtone = null
    if (!on || audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) return false
    return try {
      val r = android.media.RingtoneManager.getRingtone(ctx, android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_RINGTONE)) ?: return false
      if (Build.VERSION.SDK_INT >= 28) r.isLooping = true
      r.audioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()
      r.play(); ringtone = r; true
    } catch (_: Exception) { false }
  }

  fun dispose() { ring(false); stop(); if (call) route("off"); try { tts?.shutdown() } catch (_: Exception) {}; tts = null; ready = false }
}
