// Offline Telugu speech for Android, bundled in the app: Vosk + alphacephei's vosk-model-small-te-0.42 (Apache-2.0).
// Google's on-device recogniser often has no Telugu pack, so without this, Telugu help words were only understood online.
//   kws  : help-word listening, restricted to a grammar (help phrases + everyday words, packages/core/src/kws-grammar.ts),
//          continuous, screen-off capable under GuardService. Free-form Telugu with this small model is poor
//          (87.9 % WER on Fleurs), the grammar is what makes help words usable.
//   free : single-utterance dictation for Sakhi / fake call when there is no internet. Low accuracy: the UI says so.
// The model ships in the APK (assets/model-te) and is copied once to app storage (~128 MB) on first use; StorageService
// skips the copy when the uuid matches, so nothing is downloaded or re-copied on later launches.
package org.mother001.mothernative

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.StorageService
import java.io.File

object VoskTelugu {
  private const val ASSET = "model-te"
  private val main = Handler(Looper.getMainLooper())
  @Volatile private var model: Model? = null
  @Volatile private var loading = false
  @Volatile private var loadError: String? = null
  private val waiting = mutableListOf<(Model?) -> Unit>()

  fun bundled(ctx: Context): Boolean = try { ctx.assets.list(ASSET)?.contains("uuid") == true } catch (_: Exception) { false }

  fun status(ctx: Context): Map<String, Any?> = mapOf(
    "bundled" to bundled(ctx), "ready" to (model != null), "loading" to loading, "error" to loadError,
    "model" to "vosk-model-small-te-0.42", "licence" to "Apache-2.0",
    "unpackedBytes" to File(ctx.getExternalFilesDir(null) ?: ctx.filesDir, "model-te").walkTopDown().filter { it.isFile }.sumOf { it.length() }.toDouble(),
  )

  /** Loads the model once (copying it out of the APK the first time). Calls back on the main thread. */
  fun withModel(ctx: Context, done: (Model?) -> Unit) {
    model?.let { return done(it) }
    synchronized(waiting) { waiting.add(done); if (loading) return; loading = true }
    if (!bundled(ctx)) return finish(null, "Telugu model not bundled in this build")
    StorageService.unpack(ctx.applicationContext, ASSET, "model-te",
      { m -> finish(m, null) },
      { e -> finish(null, e.message ?: "could not unpack the Telugu model") })
  }

  private fun finish(m: Model?, err: String?) {
    model = m; loadError = err; loading = false
    val l = synchronized(waiting) { waiting.toList().also { waiting.clear() } }
    main.post { l.forEach { it(m) } }
  }

  /** One running listener at a time (the microphone has one owner).
   *  With a grammar (help words) the same audio also goes to a free-form recogniser, and every final result carries
   *  both texts: the grammar is robust in noise but drops unknown words, the free text keeps the sentence around a
   *  help word (core understandTeluguPair decides). Without a grammar: free-form only. */
  class Session(
    private val ctx: Context,
    private val grammar: String?,
    private val onText: (text: String, free: String, conf: Double, final: Boolean) -> Unit,
    private val onState: (listening: Boolean, error: String?) -> Unit,
    private val singleUtterance: Boolean,
  ) {
    @Volatile private var stopped = false
    private var thread: Thread? = null

    fun start() {
      if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return onState(false, "microphone permission denied")
      withModel(ctx) { m ->
        if (stopped) return@withModel
        if (m == null) return@withModel onState(false, loadError ?: "Telugu model unavailable")
        thread = Thread({ loop(m) }, "vosk-te").also { it.start() }
      }
    }

    @SuppressLint("MissingPermission")
    private fun loop(m: Model) {
      val rate = 16000
      var rec: AudioRecord? = null
      var kws: Recognizer? = null
      var free: Recognizer? = null
      try {
        val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        // VOICE_RECOGNITION: the phone's own noise suppression / AGC tuned for speech engines, where it has one
        rec = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, rate))
        if (rec.state != AudioRecord.STATE_INITIALIZED) { post { onState(false, "microphone busy") }; return }
        kws = (if (grammar != null) Recognizer(m, rate.toFloat(), grammar) else Recognizer(m, rate.toFloat())).apply { setWords(true) }
        free = if (grammar != null) Recognizer(m, rate.toFloat()) else null
        rec.startRecording()
        post { if (!stopped) onState(true, null) }
        val buf = ShortArray(rate / 5) // 200 ms
        val started = System.currentTimeMillis()
        while (!stopped) {
          val n = rec.read(buf, 0, buf.size)
          if (n < 0) { post { onState(false, "audio error $n") }; return }
          if (n == 0) continue
          free?.acceptWaveForm(buf, n)
          if (kws.acceptWaveForm(buf, n)) {
            val g = JSONObject(kws.result)
            val f = if (free != null) JSONObject(free.finalResult).optString("text").trim() else ""
            emitFinal(g, f)
            if (singleUtterance) break
          } else {
            val p = JSONObject(kws.partialResult).optString("partial").trim()
            if (p.isNotEmpty()) post { if (!stopped) onText(p, "", -1.0, false) }
          }
          if (singleUtterance && System.currentTimeMillis() - started > 15_000) { emitFinal(JSONObject(kws.finalResult), ""); break }
        }
      } catch (e: Exception) {
        post { if (!stopped) onState(false, e.message ?: "Telugu recogniser stopped") }
        return
      } finally {
        try { rec?.stop() } catch (_: Exception) {}
        try { rec?.release() } catch (_: Exception) {}
        try { kws?.close() } catch (_: Exception) {}
        try { free?.close() } catch (_: Exception) {}
      }
      post { if (!stopped) { stopped = true; onState(false, null) } }
    }

    private fun post(fn: () -> Unit) { main.post(fn) }

    private fun emitFinal(j: JSONObject, free: String) {
      val text = j.optString("text").trim()
      if (text.isEmpty() && free.isEmpty()) return
      val words = j.optJSONArray("result")
      var sum = 0.0; var n = 0
      if (words != null) for (i in 0 until words.length()) { val w = words.getJSONObject(i); if (w.optString("word") != "[unk]") { sum += w.optDouble("conf", 0.0); n++ } }
      val conf = if (n > 0) sum / n else 0.0
      post { if (!stopped) onText(text, free, conf, true) }
    }

    fun stop() {
      if (stopped) return
      stopped = true
      thread = null // the loop sees `stopped` within 200 ms and releases the microphone
      onState(false, null)
    }
  }
}
