// Android half of the local native module: PIN hashing (PBKDF2-HMAC-SHA256 over the password's UTF-8 bytes,
// byte-identical to iOS CommonCrypto and to packages/core/src/crypto), the Tracker Scan Bluetooth scanner and the
// read-only Phone Privacy Check. Everything else in modules/mother-native is iOS-only and the JS reports it as
// unavailable on Android.
// (package is org.*, not in.*: Expo's generated module list does not escape the Kotlin keyword "in")
package org.mother001.mothernative

import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class MotherNativeAndroidModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MotherNativeAndroid")
    Events("onBleScan", "onBleState", "onRelayPeer", "onRelayFrame", "onRelayState", "onSmsStatus", "onVoiceSosTranscript", "onVoiceSosState", "onDictation", "onGuardScreen", "onTts")

    // ── Tracker Scan ──
    Function("bleState") { scanner().state() }
    AsyncFunction("startBleScan") { scanner().start() }.runOnQueue(Queues.MAIN)
    AsyncFunction("stopBleScan") { scanner().stop(); true }.runOnQueue(Queues.MAIN)
    OnDestroy { GuardService.onScreen = null; endHeadless(); callVoice?.dispose(); ble?.stop(); relay?.stop(); voiceSos?.stop(); dictationEngine?.stop(); smsSender?.dispose() }

    // ── Talk to Sakhi / Voice Rights Q&A dictation (Android SpeechRecognizer EXTRA_PREFER_OFFLINE) ──
    Function("dictationOnDevice") { _: String -> dict().isOnDeviceAvailable() }
    AsyncFunction("startDictation") { locale: String, silenceSeconds: Double, grammar: String? ->
      dict().start(locale, silenceSeconds, grammar)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("stopDictation") { dict().stop() }.runOnQueue(Queues.MAIN)
    AsyncFunction("requestListeningPermissions") {
      val granted = androidx.core.content.ContextCompat.checkSelfPermission(
        ctx(), android.Manifest.permission.RECORD_AUDIO
      ) == android.content.pm.PackageManager.PERMISSION_GRANTED
      mapOf("microphone" to granted, "speech" to granted)
    }

    // ── R1.3: Android native SmsManager (opt-in SEND_SMS, honest Sent/Delivered callbacks) ──
    Function("smsStatus") { sms().telephonyStatus() }
    AsyncFunction("sendSosSmsBatch") { incidentId: String, message: String, contacts: List<Map<String, Any?>>, retryFailed: Boolean ->
      sms().sendBatch(incidentId, message, contacts, retryFailed)
    }
    Function("clearSmsIncident") { incidentId: String -> sms().clearIncident(incidentId); true }

    // ── Protection that keeps running with the screen off (GuardService.kt) ──
    AsyncFunction("guardStart") { title: String, text: String, holdCpu: Boolean ->
      GuardService.onScreen = { on -> sendEvent("onGuardScreen", mapOf("on" to on)) }
      beginHeadless()
      GuardService.start(ctx(), title, text, holdCpu)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("guardStop") { endHeadless(); GuardService.onScreen = null; GuardService.stop(ctx()); true }.runOnQueue(Queues.MAIN)
    Function("guardState") { GuardService.state(ctx()) }
    AsyncFunction("guardAlert") { title: String, text: String -> GuardService.alert(ctx(), appContext.currentActivity, title, text); true }.runOnQueue(Queues.MAIN)
    AsyncFunction("guardClearAlert") { GuardService.clearAlert(ctx(), appContext.currentActivity); true }.runOnQueue(Queues.MAIN)
    Function("openSystemSetting") { which: String -> DeviceTools.openSystemSetting(ctx(), which) }

    // ── Offline language packs of the phone's recogniser ──
    AsyncFunction("speechSupport") { promise: expo.modules.kotlin.Promise -> SpeechPicker.support(ctx(), listOf("te-IN", "hi-IN", "en-IN")) { promise.resolve(it) } }
    Function("downloadSpeechPack") { locale: String -> SpeechPicker.download(ctx(), SpeechPicker.locale(locale)) }

    // ── Speech out (CallVoice.kt) ──
    AsyncFunction("ttsVoices") { lang: String, promise: expo.modules.kotlin.Promise -> tts().voices(lang) { promise.resolve(it) } }.runOnQueue(Queues.MAIN)
    AsyncFunction("ttsSpeak") { id: String, text: String, locale: String, voice: String, rate: Double, pitch: Double, promise: expo.modules.kotlin.Promise ->
      tts().speak(id, text, locale, voice, rate, pitch) { promise.resolve(it) }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("ttsStop") { callVoice?.stop(); true }.runOnQueue(Queues.MAIN)
    AsyncFunction("ring") { on: Boolean -> tts().ring(on) }.runOnQueue(Queues.MAIN)
    AsyncFunction("callAudio") { mode: String -> tts().route(mode) }.runOnQueue(Queues.MAIN)

    // ── R1.1 / R1.2: Android offline voice SOS (SpeechRecognizer EXTRA_PREFER_OFFLINE) ──
    Function("voiceSosInfo") { voice().capabilities() }
    AsyncFunction("startVoiceSos") { locale: String, grammar: String? -> voice().start(locale, grammar) }.runOnQueue(Queues.MAIN)
    Function("teluguOfflineStatus") { VoskTelugu.status(ctx()) }
    AsyncFunction("prepareTeluguOffline") { promise: expo.modules.kotlin.Promise -> VoskTelugu.withModel(ctx()) { m -> promise.resolve(VoskTelugu.status(ctx()) + mapOf("ok" to (m != null))) } }
    AsyncFunction("stopVoiceSos") { voice().stop(); true }.runOnQueue(Queues.MAIN)

    // ── R1.5: Compliant 5-power-button Emergency SOS settings helper ──
    Function("powerButtonStatus") { PowerButtonHelper.status() }
    Function("openEmergencySosSettings") { PowerButtonHelper.openEmergencySettings(ctx()) }

    // ── Device hardware tools: honest IR blaster capability, torch toggle, Default Assistant settings ──
    Function("sensorCapabilities") { DeviceTools.sensorCapabilities(ctx()) }
    Function("setTorch") { on: Boolean -> DeviceTools.setTorch(ctx(), on) }
    Function("openAssistantSettings") { DeviceTools.openAssistantSettings(ctx()) }

    // ── R2.2: WorkManager offline vaccine & ANC reminders ──
    AsyncFunction("scheduleCareReminders") { reminders: List<Map<String, Any?>> ->
      VaccineReminderWorker.scheduleBatch(ctx(), reminders)
    }
    AsyncFunction("cancelCareReminders") { VaccineReminderWorker.cancelAll(ctx()) }
    AsyncFunction("cancelCareReminderIds") { ids: List<String> -> VaccineReminderWorker.cancelIds(ctx(), ids) }

    // ── Offline SOS relay radio (RelayRadio.kt): moves opaque frames; all checks run in JavaScript ──
    AsyncFunction("relayStart") { radio().start() }.runOnQueue(Queues.MAIN)
    AsyncFunction("relayStop") { relay?.stop(); true }.runOnQueue(Queues.MAIN)
    Function("relayState") { relay?.state() ?: mapOf("running" to false) }
    AsyncFunction("relayConnect") { peer: String, promise: expo.modules.kotlin.Promise ->
      val r = relay ?: return@AsyncFunction promise.resolve(mapOf("ok" to false, "error" to "relay off", "maxFrame" to 0))
      r.connect(peer) { err, max -> promise.resolve(mapOf("ok" to (err == null), "error" to err, "maxFrame" to max)) }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("relayWrite") { peer: String, frameB64: String, promise: expo.modules.kotlin.Promise ->
      val r = relay ?: return@AsyncFunction promise.resolve(mapOf("ok" to false, "error" to "relay off"))
      val data = try { Base64.decode(frameB64, Base64.DEFAULT) } catch (_: IllegalArgumentException) { return@AsyncFunction promise.resolve(mapOf("ok" to false, "error" to "bad frame")) }
      r.write(peer, data) { err -> promise.resolve(mapOf("ok" to (err == null), "error" to err)) }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("relayNotify") { peer: String, frameB64: String -> relay?.notify(peer, Base64.decode(frameB64, Base64.DEFAULT)) ?: false }.runOnQueue(Queues.MAIN)

    // ── Phone Privacy Check ──
    Function("privacyChecks") { PrivacyChecks.run(ctx()) }

    // ── On-device text reading for Sakhi documents (TextReader.kt, ML Kit; runs off the main thread) ──
    AsyncFunction("readText") { uri: String -> TextReader.read(ctx(), uri) }
    AsyncFunction("photoColour") { uri: String -> TextReader.colour(ctx(), uri) }

    AsyncFunction("pbkdf2") { password: String, saltB64: String, iterations: Int, length: Int ->
      if (iterations < 1 || length < 1) throw CodedException("PBKDF2", "bad parameters", null)
      val salt = try { Base64.decode(saltB64, Base64.DEFAULT) } catch (e: IllegalArgumentException) {
        throw CodedException("BadSalt", "salt is not base64", e)
      }
      Base64.encodeToString(pbkdf2(password.toByteArray(Charsets.UTF_8), salt, iterations, length), Base64.NO_WRAP)
    }
  }

  private var callVoice: CallVoice? = null
  private fun tts(): CallVoice = callVoice ?: CallVoice(ctx()) { name, body -> sendEvent(name, body) }.also { callVoice = it }

  // React Native stops JavaScript timers when the app leaves the screen unless a headless task is running. The SOS
  // countdown, retries and uploads are timers, so one task stays open for as long as the guard runs.
  private var headless: Int? = null
  private fun headlessCtx() = (ctx() as? com.facebook.react.bridge.ReactContext)?.let { com.facebook.react.jstasks.HeadlessJsTaskContext.getInstance(it) }
  private fun beginHeadless() {
    if (headless != null) return
    headless = try { headlessCtx()?.startTask(com.facebook.react.jstasks.HeadlessJsTaskConfig("MotherGuard", com.facebook.react.bridge.Arguments.createMap(), 0, true)) } catch (e: Exception) { android.util.Log.w("mother-guard", "headless task", e); null }
  }
  private fun endHeadless() {
    val id = headless ?: return
    headless = null
    try { headlessCtx()?.let { if (it.isTaskRunning(id)) it.finishTask(id) } } catch (_: Exception) {}
  }

  private var ble: BleTrackerScanner? = null
  private var relay: RelayRadio? = null
  private var smsSender: SmsSender? = null
  private var voiceSos: OfflineVoiceSos? = null
  private var dictationEngine: AndroidDictation? = null
  private fun sms(): SmsSender = smsSender ?: SmsSender(ctx()) { name, body -> sendEvent(name, body) }.also { smsSender = it }
  private fun voice(): OfflineVoiceSos = voiceSos ?: OfflineVoiceSos(ctx()) { name, body -> sendEvent(name, body) }.also { voiceSos = it }
  private fun dict(): AndroidDictation = dictationEngine ?: AndroidDictation(ctx()) { name, body -> sendEvent(name, body) }.also { dictationEngine = it }
  private fun radio(): RelayRadio = relay ?: RelayRadio(ctx()) { name, body -> sendEvent(name, body) }.also { relay = it }
  private fun ctx() = appContext.reactContext ?: throw CodedException("NoContext", "app context is not ready", null)
  private fun scanner(): BleTrackerScanner = ble ?: BleTrackerScanner(ctx(),
    { b -> sendEvent("onBleScan", mapOf("adverts" to b)) },
    { s -> sendEvent("onBleState", s) }).also { ble = it }

  /** RFC 8018 PBKDF2 with HMAC-SHA256 on raw bytes (PBEKeySpec would re-encode the password from chars). */
  private fun pbkdf2(pw: ByteArray, salt: ByteArray, iterations: Int, length: Int): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(if (pw.isEmpty()) EmptyKey else SecretKeySpec(pw, "HmacSHA256"))
    val hLen = mac.macLength
    val blocks = (length + hLen - 1) / hLen
    val out = ByteArray(length)
    for (i in 1..blocks) {
      mac.update(salt)
      mac.update(byteArrayOf((i ushr 24).toByte(), (i ushr 16).toByte(), (i ushr 8).toByte(), i.toByte()))
      var u = mac.doFinal()
      val t = u.copyOf()
      for (j in 1 until iterations) {
        u = mac.doFinal(u)
        for (k in t.indices) t[k] = (t[k].toInt() xor u[k].toInt()).toByte()
      }
      System.arraycopy(t, 0, out, (i - 1) * hLen, minOf(hLen, length - (i - 1) * hLen))
    }
    return out
  }

  /** HMAC accepts an empty key (RFC 2104 pads it with zeros); SecretKeySpec rejects empty arrays. */
  private object EmptyKey : javax.crypto.SecretKey {
    override fun getAlgorithm() = "HmacSHA256"
    override fun getFormat() = "RAW"
    override fun getEncoded() = ByteArray(0)
  }
}
