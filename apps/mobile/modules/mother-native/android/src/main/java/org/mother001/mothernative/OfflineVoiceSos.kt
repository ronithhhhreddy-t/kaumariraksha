// Listens for her help words in a loop. Android's recogniser hears one utterance at a time, so a new session starts
// as soon as the last one ends. Uses the on-device pack when installed (SpeechPicker); every event says which.
// GuardService keeps this alive with the screen off; without it Android silences a background microphone.
package org.mother001.mothernative

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat

class OfflineVoiceSos(
  private val ctx: Context,
  private val emit: (String, Map<String, Any?>) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  @Volatile private var running = false
  private var wanted = "te-IN"
  private var locale = "te-IN"
  private var onDevice = false
  private var failures = 0
  private var session = 0
  /** Telugu with the bundled offline model (VoskTelugu); null = Android's recogniser */
  private var vosk: VoskTelugu.Session? = null

  private fun micGranted() = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

  fun capabilities(): Map<String, Any?> = mapOf(
    "engine" to "android-speech", "available" to SpeechPicker.anyService(ctx), "onDeviceRecognitionAvailable" to SpeechPicker.onDeviceService(ctx),
    "microphoneGranted" to micGranted(), "supportedLocales" to listOf("te-IN", "hi-IN", "en-IN"), "pluggableBackends" to listOf("vosk", "sherpa-onnx"),
    "teluguOffline" to VoskTelugu.status(ctx),
  )

  fun start(tag: String, grammar: String? = null): Map<String, Any?> {
    wanted = SpeechPicker.locale(tag)
    // Telugu: the bundled offline model, whatever the network. Google's Telugu is online-only on most phones.
    if (wanted == "te-IN" && grammar != null && VoskTelugu.bundled(ctx)) {
      if (!micGranted()) return mapOf("running" to false, "error" to "microphone permission denied", "onDevice" to false)
      main.removeCallbacksAndMessages(null)
      session++; release()
      running = true; locale = "te-IN"; onDevice = true
      startVosk(grammar)
      return mapOf("running" to true, "locale" to locale, "onDevice" to true, "engine" to "vosk-te")
    }
    locale = SpeechPicker.forHelpWords(ctx, wanted)
    if (!micGranted()) return mapOf("running" to false, "error" to "microphone permission denied", "onDevice" to false)
    if (!SpeechPicker.anyService(ctx)) return mapOf("running" to false, "error" to "no speech recogniser on this phone", "onDevice" to false)
    main.removeCallbacksAndMessages(null)
    running = true
    failures = 0
    main.post { next() }
    return mapOf("running" to true, "locale" to locale, "onDevice" to (SpeechPicker.onDeviceService(ctx) && SpeechPicker.packInstalled(locale) != false), "engine" to "android-speech")
  }

  private fun state(listening: Boolean, error: String? = null) =
    emit("onVoiceSosState", mapOf("running" to running, "listening" to listening, "locale" to locale, "onDevice" to onDevice) + (if (error != null) mapOf("error" to error) else emptyMap()))

  private fun heard(texts: List<String>, final: Boolean) {
    if (texts.isEmpty()) return
    failures = 0
    emit("onVoiceSosTranscript", mapOf("text" to texts.first(), "alts" to texts.drop(1).take(3), "final" to final, "locale" to locale, "onDevice" to onDevice, "at" to System.currentTimeMillis().toDouble()))
  }

  private fun startVosk(grammar: String) {
    val mine = session
    vosk = VoskTelugu.Session(ctx, grammar,
      onText = { text, free, conf, final ->
        if (running && mine == session) {
          failures = 0
          emit("onVoiceSosTranscript", mapOf("text" to text, "free" to free, "alts" to emptyList<String>(), "final" to final, "locale" to locale, "onDevice" to true, "engine" to "vosk-te", "conf" to conf, "at" to System.currentTimeMillis().toDouble()))
        }
      },
      onState = { listening, error ->
        if (running && mine == session) {
          emit("onVoiceSosState", mapOf("running" to running, "listening" to listening, "locale" to locale, "onDevice" to true, "engine" to "vosk-te") + (if (error != null) mapOf("error" to error) else emptyMap()))
          // the recogniser stopped by itself (audio error): start again with back-off, like the Android path
          if (!listening && error != null) { failures++; main.postDelayed({ if (running && mine == session) { vosk?.stop(); startVosk(grammar) } }, minOf(10_000L, 400L * (1L shl minOf(failures, 5)))) }
        }
      },
      singleUtterance = false)
    vosk?.start()
  }

  private fun again(delayMs: Long) { if (running) main.postDelayed({ next() }, delayMs) }

  private fun next() {
    if (!running) return
    val mine = ++session
    release()
    locale = SpeechPicker.forHelpWords(ctx, wanted)
    try {
      val (sr, local) = SpeechPicker.create(ctx, locale)
      onDevice = local
      recognizer = sr
      sr.setRecognitionListener(object : RecognitionListener {
        private fun current() = running && mine == session
        override fun onReadyForSpeech(params: Bundle?) { if (current()) state(true) }
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(eventType: Int, params: Bundle?) {}
        override fun onPartialResults(partialResults: Bundle?) { if (current()) heard(SpeechPicker.texts(partialResults), false) }
        override fun onResults(results: Bundle?) { if (current()) { heard(SpeechPicker.texts(results), true); again(60) } }
        override fun onError(error: Int) {
          if (!current()) return
          when {
            error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> again(60)
            error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { running = false; state(false, SpeechPicker.errorName(error)) }
            onDevice && SpeechPicker.packMissing(error) -> { SpeechPicker.markMissing(locale); state(false, SpeechPicker.errorName(error)); again(200) }
            else -> { failures++; state(false, SpeechPicker.errorName(error)); again(minOf(10_000L, 400L * (1L shl minOf(failures, 5)))) }
          }
        }
      })
      sr.startListening(SpeechPicker.intent(locale, local))
    } catch (e: Exception) {
      failures++
      state(false, e.message ?: "failed to start")
      again(minOf(10_000L, 1000L * failures))
    }
  }

  private fun release() {
    try { vosk?.stop() } catch (_: Exception) {}
    vosk = null
    try { recognizer?.cancel() } catch (_: Exception) {}
    try { recognizer?.destroy() } catch (_: Exception) {}
    recognizer = null
  }

  fun stop() {
    val was = running
    running = false
    main.post { session++; release(); if (was) state(false) }
  }
}
