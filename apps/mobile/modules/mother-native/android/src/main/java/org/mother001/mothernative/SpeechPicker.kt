// One place that decides HOW this phone can recognise speech in a language, and says so honestly:
//   on-device recogniser when that language's pack is installed (works with no internet, audio stays on the phone),
//   else the phone's normal recogniser (may use Google's servers), else nothing.
// Android 13+ can list the installed packs and start a download (the system shows its own dialog).
package org.mother001.mothernative

import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.concurrent.ConcurrentHashMap

object SpeechPicker {
  private val main = Handler(Looper.getMainLooper())
  /** locale → pack installed on this phone (filled by [support], and corrected when a session says the pack is missing) */
  private val installed = ConcurrentHashMap<String, Boolean>()

  fun locale(tag: String): String = when {
    tag.startsWith("te") -> "te-IN"
    tag.startsWith("hi") -> "hi-IN"
    else -> "en-IN"
  }

  fun onDeviceService(ctx: Context): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)
  fun anyService(ctx: Context): Boolean = onDeviceService(ctx) || SpeechRecognizer.isRecognitionAvailable(ctx)
  fun packInstalled(locale: String): Boolean? = installed[locale]
  fun online(ctx: Context): Boolean {
    val cm = ctx.getSystemService(ConnectivityManager::class.java) ?: return false
    return cm.getNetworkCapabilities(cm.activeNetwork ?: return false)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
  }
  /** For help words only: without internet and without her language's pack, a language that is on the phone is better
   *  than hearing nothing ("help" is the same word in all three). Back to her language as soon as it can work. */
  fun forHelpWords(ctx: Context, locale: String): String =
    if (installed[locale] == true || online(ctx)) locale else listOf("en-IN", "hi-IN").firstOrNull { installed[it] == true } ?: locale
  fun markMissing(locale: String) { installed[locale] = false }

  /** Recogniser for this locale, with whether it is the on-device one. Main thread only. */
  fun create(ctx: Context, locale: String): Pair<SpeechRecognizer, Boolean> {
    // Only when the pack is KNOWN to be installed, or there is no internet (then nothing else could work). An unknown
    // pack used to go to the on-device recogniser, which on some phones answers a Telugu request in another language.
    val known = installed[locale]
    val local = onDeviceService(ctx) && (known == true || (known == null && !online(ctx)))
    return if (local && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx) to true
    else SpeechRecognizer.createSpeechRecognizer(ctx) to false
  }

  fun intent(locale: String, onDevice: Boolean, silenceMs: Long? = null): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, onDevice)
    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 4)
    if (silenceMs != null) {
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, silenceMs.toInt()) // an Int: Android ignores a Long here
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, silenceMs.toInt()) // an Int: Android ignores a Long here
    }
  }

  fun texts(b: Bundle?): List<String> = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() }

  /** True when the error means "this language is not on the phone" (so the normal recogniser should be tried). */
  fun packMissing(error: Int): Boolean = error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ||
    (Build.VERSION.SDK_INT >= 31 && (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE))

  fun errorName(error: Int): String = when (error) {
    SpeechRecognizer.ERROR_AUDIO -> "audio error"
    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "microphone permission denied"
    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "no internet and no offline language pack"
    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no speech"
    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "recogniser busy"
    10 -> "too many requests"
    11 -> "recogniser disconnected"
    12 -> "language not supported on this phone"
    13 -> "language pack not downloaded"
    else -> "error $error"
  }

  /** What the phone's on-device recogniser has, per language. Calls back once, on the main thread. */
  fun support(ctx: Context, locales: List<String>, done: (Map<String, Any?>) -> Unit) {
    val base = mapOf("onDeviceService" to onDeviceService(ctx), "anyService" to SpeechRecognizer.isRecognitionAvailable(ctx))
    if (Build.VERSION.SDK_INT < 33 || !onDeviceService(ctx)) { done(base + mapOf("known" to false, "languages" to locales.associateWith { "unknown" })); return }
    main.post {
      val sr = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
      var finished = false
      fun end(r: Map<String, Any?>) { if (finished) return; finished = true; try { sr.destroy() } catch (_: Exception) {}; done(base + r) }
      main.postDelayed({ end(mapOf("known" to false, "languages" to locales.associateWith { "unknown" }, "error" to "timeout")) }, 6000)
      try {
        sr.checkRecognitionSupport(intent("en-IN", true), ctx.mainExecutor, object : RecognitionSupportCallback {
          override fun onSupportResult(s: RecognitionSupport) {
            fun has(list: List<String>, l: String) = list.any { it.equals(l, true) || it.replace('_', '-').equals(l, true) }
            end(mapOf("known" to true, "languages" to locales.associateWith { l ->
              val st = when { has(s.installedOnDeviceLanguages, l) -> "installed"; has(s.pendingOnDeviceLanguages, l) -> "downloading"; has(s.supportedOnDeviceLanguages, l) -> "available"; else -> "unsupported" }
              installed[l] = st == "installed"
              st
            }))
          }
          override fun onError(error: Int) { end(mapOf("known" to false, "languages" to locales.associateWith { "unknown" }, "error" to errorName(error))) }
        })
      } catch (e: Exception) { end(mapOf("known" to false, "languages" to locales.associateWith { "unknown" }, "error" to (e.message ?: "failed"))) }
    }
  }

  /** Ask Android to download a language pack for offline recognition (the system shows its own dialog). */
  fun download(ctx: Context, locale: String): Boolean {
    if (Build.VERSION.SDK_INT < 33 || !onDeviceService(ctx)) return false
    main.post {
      try {
        val sr = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
        sr.triggerModelDownload(intent(locale, true))
        main.postDelayed({ try { sr.destroy() } catch (_: Exception) {} }, 60_000)
        installed.remove(locale)
      } catch (_: Exception) { /* the screen re-reads the support state */ }
    }
    return true
  }
}
