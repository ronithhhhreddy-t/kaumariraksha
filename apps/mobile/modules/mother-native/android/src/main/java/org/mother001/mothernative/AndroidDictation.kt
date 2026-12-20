// Android counterpart to iOS Dictation.swift: single-utterance speech-to-text for
// "Talk to Sakhi" and "Ask Offline Rights Q&A by voice".
// Uses Android on-device SpeechRecognizer (API 31+) when available and always sets
// EXTRA_PREFER_OFFLINE = true so offline te-IN / hi-IN / en-IN packs work with zero internet.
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

class AndroidDictation(
  private val ctx: Context,
  private val emit: (String, Map<String, Any?>) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var running = false
  private var onDevice = false
  private var activeLocale = "te-IN"
  private var lastText = ""

  private var retried = false
  /** when this listening session began; the phone's offline recogniser can end after ~1 s of silence before she
   *  has started talking, so until speech is heard it is restarted quietly for up to WAIT_FOR_SPEECH_MS */
  private var startedAt = 0L
  private val WAIT_FOR_SPEECH_MS = 8_000L
  private fun shouldWaitMore(): Boolean = running && lastText.isEmpty() && System.currentTimeMillis() - startedAt < WAIT_FOR_SPEECH_MS
  private var vosk: VoskTelugu.Session? = null
  fun isOnDeviceAvailable(): Boolean = SpeechPicker.onDeviceService(ctx)

  fun start(locale: String, silenceSeconds: Double, grammar: String? = null): Map<String, Any?> {
    activeLocale = SpeechPicker.locale(locale)
    val micGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    if (!micGranted) {
      emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to "permission-denied", "text" to "", "onDevice" to false, "locale" to activeLocale))
      return mapOf("running" to false, "onDevice" to false, "locale" to activeLocale, "error" to "permission-denied")
    }
    val avail = isOnDeviceAvailable() || SpeechRecognizer.isRecognitionAvailable(ctx)
    if (!avail) {
      emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to "unavailable", "text" to "", "onDevice" to false, "locale" to activeLocale))
      return mapOf("running" to false, "onDevice" to false, "locale" to activeLocale, "error" to "unavailable")
    }

    stopInternal(emitState = false, reason = "restart")
    // Telugu with no internet and no Google Telugu pack: the bundled offline model (lower accuracy; the screen says so)
    if (activeLocale == "te-IN" && VoskTelugu.bundled(ctx) && !SpeechPicker.online(ctx) && SpeechPicker.packInstalled("te-IN") != true) {
      running = true; onDevice = true; lastText = ""
      main.post { listenVosk(grammar) }
      return mapOf("running" to true, "onDevice" to true, "locale" to activeLocale, "engine" to "vosk-te")
    }
    onDevice = isOnDeviceAvailable() && SpeechPicker.packInstalled(activeLocale) != false
    running = true
    retried = false
    lastText = ""
    startedAt = System.currentTimeMillis()
    val silenceMs = (silenceSeconds.coerceIn(0.8, 5.0) * 1000.0).toLong()

    main.post { listen(silenceMs) }
    return mapOf("running" to true, "onDevice" to onDevice, "locale" to activeLocale)
  }

  private fun listen(silenceMs: Long) {
      try {
        val (sr, local) = SpeechPicker.create(ctx, activeLocale)
        onDevice = local
        sr.setRecognitionListener(object : RecognitionListener {
          override fun onReadyForSpeech(params: Bundle?) {
            emit("onDictation", mapOf("type" to "state", "running" to true, "onDevice" to onDevice, "locale" to activeLocale))
          }
          override fun onBeginningOfSpeech() {}
          override fun onRmsChanged(rmsdB: Float) {
            val norm = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f).toDouble()
            emit("onDictation", mapOf("type" to "level", "level" to norm))
          }
          override fun onBufferReceived(buffer: ByteArray?) {}
          override fun onEndOfSpeech() {}
          override fun onError(error: Int) {
            android.util.Log.i("MotherDictation", "error=$error locale=$activeLocale onDevice=$onDevice heard=${lastText.isNotEmpty()} t=${System.currentTimeMillis() - startedAt}ms")
            if (!running) return
            // the offline pack is missing: try once more with the phone's normal recogniser (needs internet)
            if (onDevice && !retried && SpeechPicker.packMissing(error) && SpeechRecognizer.isRecognitionAvailable(ctx)) {
              retried = true; SpeechPicker.markMissing(activeLocale); cleanup(); listen(silenceMs); return
            }
            // nothing heard yet and still inside the waiting window: listen again without telling the screen
            if ((error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) && shouldWaitMore()) {
              cleanup(); main.postDelayed({ if (running) listen(silenceMs) }, 120); return
            }
            val reason = when (error) {
              SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech"
              SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission-denied"
              SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, 12, 13 -> "offline-pack-missing"
              else -> "error-$error"
            }
            val finalText = lastText
            running = false
            cleanup()
            emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to reason, "text" to finalText, "onDevice" to onDevice, "locale" to activeLocale))
          }
          override fun onResults(results: Bundle?) {
            val best = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
            if (best.isNotEmpty()) {
              lastText = best
              emit("onDictation", mapOf("type" to "text", "text" to best, "final" to true, "onDevice" to onDevice))
            } else if (shouldWaitMore()) { cleanup(); main.postDelayed({ if (running) listen(silenceMs) }, 120); return }
            running = false
            cleanup()
            emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to "final", "text" to lastText, "onDevice" to onDevice, "locale" to activeLocale))
          }
          override fun onPartialResults(partialResults: Bundle?) {
            val best = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
            if (best.isNotEmpty()) {
              lastText = best
              emit("onDictation", mapOf("type" to "text", "text" to best, "final" to false, "onDevice" to onDevice))
            }
          }
          override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        recognizer = sr

        sr.startListening(SpeechPicker.intent(activeLocale, onDevice, silenceMs))
      } catch (e: Exception) {
        running = false
        cleanup()
        emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to (e.message ?: "failed"), "text" to "", "onDevice" to onDevice, "locale" to activeLocale))
      }
  }

  private fun listenVosk(grammar: String?) {
    vosk = VoskTelugu.Session(ctx, grammar,
      onText = { text, _, conf, final ->
        if (running) {
          lastText = text
          emit("onDictation", mapOf("type" to "text", "text" to text, "final" to final, "onDevice" to true, "engine" to "vosk-te", "conf" to conf))
        }
      },
      onState = { listening, error ->
        if (listening) emit("onDictation", mapOf("type" to "state", "running" to true, "onDevice" to true, "locale" to activeLocale, "engine" to "vosk-te"))
        else if (running) {
          running = false
          emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to (error ?: if (lastText.isEmpty()) "no-speech" else "final"), "text" to lastText, "onDevice" to true, "locale" to activeLocale, "engine" to "vosk-te"))
        }
      },
      singleUtterance = true)
    vosk?.start()
  }

  fun stop(): Boolean {
    stopInternal(emitState = true, reason = "user-cancel")
    return true
  }

  private fun stopInternal(emitState: Boolean, reason: String) {
    val wasRunning = running
    val textCopy = lastText
    running = false
    main.post {
      cleanup()
      if (emitState && wasRunning) {
        emit("onDictation", mapOf("type" to "state", "running" to false, "reason" to reason, "text" to textCopy, "onDevice" to onDevice, "locale" to activeLocale))
      }
    }
  }

  private fun cleanup() {
    try { vosk?.stop() } catch (_: Exception) {}
    vosk = null
    try { recognizer?.stopListening() } catch (_: Exception) {}
    try { recognizer?.cancel() } catch (_: Exception) {}
    try { recognizer?.destroy() } catch (_: Exception) {}
    recognizer = null
  }
}
