// R1.5: Compliant Android 5-power-button Emergency SOS integration helper.
// Android prohibits ordinary apps from intercepting the system power button sequence directly.
// This helper does NOT use root or abuse AccessibilityService; instead it opens the platform's
// native Emergency SOS / Safety Center settings and reports honest capability details.
package org.mother001.mothernative

import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings

object PowerButtonHelper {
  fun status(): Map<String, Any?> = mapOf(
    "directAppInterceptionSupported" to false,
    "reason" to "Android reserves the 5-power-button gesture for the OS Emergency SOS service (no root or Accessibility abuse used).",
    "nativeSettingsAvailable" to (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S),
    "recommendedAction" to "Enable Android Emergency SOS (5x power press) in System Settings > Safety & emergency, and use Kaumari Raksha's long-press SOS / offline voice keyword inside the app.",
  )

  fun openEmergencySettings(ctx: Context): Map<String, Any?> {
    val candidates = listOf(
      "android.settings.SAFETY_CENTER_SETTINGS",
      "com.android.settings.action.EMERGENCY_SOS",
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
    return mapOf("opened" to false, "error" to "Could not open system settings")
  }
}
