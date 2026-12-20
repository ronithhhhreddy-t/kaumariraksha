// Hardware device helpers for Android:
// 1. Honest IR blaster capability check (ConsumerIrManager is TRANSMIT-ONLY on Android; no receive/detect API exists).
// 2. Native rear torch toggle via CameraManager.setTorchMode for the Hidden Camera Check "torch glint" sweep.
// 3. Compliant Digital Assistant settings deep-link so the user can choose Sakhi (MOTHER:001) as Android default assistant.
package org.mother001.mothernative

import android.content.Context
import android.content.Intent
import android.hardware.ConsumerIrManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.provider.Settings

object DeviceTools {
  private var torchOn = false

  fun sensorCapabilities(ctx: Context): Map<String, Any?> {
    val ir = ctx.getSystemService(Context.CONSUMER_IR_SERVICE) as? ConsumerIrManager
    val hasIrBlaster = try { ir?.hasIrEmitter() == true } catch (_: Exception) { false }
    val hasFlash = try { findTorchCameraId(ctx) != null } catch (_: Exception) { false }
    return mapOf(
      "hasIrBlaster" to hasIrBlaster,
      "irBlasterReceiveSupported" to false,
      "irNote" to if (hasIrBlaster) {
        "Built-in IR blaster detected. On Android, ConsumerIrManager is transmit-only (TV/AC remote) and cannot receive or sense IR light from hidden cameras."
      } else {
        "No IR blaster detected on this device."
      },
      "hasTorch" to hasFlash,
      "torchOn" to torchOn,
    )
  }

  private fun findTorchCameraId(ctx: Context): String? {
    val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as? CameraManager ?: return null
    for (id in cm.cameraIdList) {
      val chars = cm.getCameraCharacteristics(id)
      val facing = chars.get(CameraCharacteristics.LENS_FACING)
      val flash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
      if (flash && facing == CameraCharacteristics.LENS_FACING_BACK) return id
    }
    return cm.cameraIdList.firstOrNull { id ->
      cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
    }
  }

  fun setTorch(ctx: Context, on: Boolean): Map<String, Any?> {
    return try {
      val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
        ?: return mapOf("ok" to false, "torchOn" to torchOn, "error" to "Camera service unavailable")
      val id = findTorchCameraId(ctx)
        ?: return mapOf("ok" to false, "torchOn" to false, "error" to "No torch/flash available on this device")
      cm.setTorchMode(id, on)
      torchOn = on
      mapOf("ok" to true, "torchOn" to torchOn)
    } catch (e: Exception) {
      mapOf("ok" to false, "torchOn" to torchOn, "error" to (e.message ?: "Failed to toggle torch"))
    }
  }

  /** Opens one exact Android settings page for this app. She makes the choice there; nothing is changed for her. */
  fun openSystemSetting(ctx: Context, which: String): Boolean {
    val pkg = android.net.Uri.parse("package:${ctx.packageName}")
    val intents = when (which) {
      "battery" -> listOf(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg), Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      "full-screen" -> (if (android.os.Build.VERSION.SDK_INT >= 34) listOf(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg)) else emptyList()) + Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
      "tts" -> listOf(Intent("com.android.settings.TTS_SETTINGS"), Intent(Settings.ACTION_SETTINGS))
      // Google's "install voice data" screen, where Telugu / Hindi voices can be downloaded for offline use
      "tts-install" -> listOf(Intent(android.speech.tts.TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).setPackage("com.google.android.tts"), Intent(android.speech.tts.TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA), Intent("com.android.settings.TTS_SETTINGS"))
      "location" -> listOf(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
      else -> listOf(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg))
    }
    for (i in intents) try { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true } catch (_: Exception) {}
    return false
  }

  fun openAssistantSettings(ctx: Context): Map<String, Any?> {
    val candidates = listOf(
      Settings.ACTION_VOICE_INPUT_SETTINGS,
      Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS,
      Settings.ACTION_SETTINGS,
    )
    for (action in candidates) {
      try {
        val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (intent.resolveActivity(ctx.packageManager) != null) {
          ctx.startActivity(intent)
          return mapOf("opened" to true, "action" to action)
        }
      } catch (_: Exception) {}
    }
    return mapOf("opened" to false, "error" to "Could not open assistant settings")
  }
}
