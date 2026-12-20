// Phone Privacy Check, Android side: read-only checks for the usual signs of stalkerware or someone else's
// control of the phone. Nothing is changed; the app explains each finding and how to fix it.
package org.mother001.mothernative

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.KeyguardManager
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings
import android.view.accessibility.AccessibilityManager

object PrivacyChecks {
  private fun label(ctx: Context, pkg: String): String = try {
    val pm = ctx.packageManager
    pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
  } catch (_: PackageManager.NameNotFoundException) { pkg }

  fun run(ctx: Context): Map<String, Any?> {
    val am = ctx.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
    val access = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
      ?.mapNotNull { it.resolveInfo?.serviceInfo?.packageName }
      ?.distinct()
      ?.map { mapOf("package" to it, "label" to label(ctx, it)) } ?: emptyList()

    val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
    val admins = dpm?.activeAdmins?.map { it.packageName }?.distinct()
      ?.map { mapOf("package" to it, "label" to label(ctx, it)) } ?: emptyList()

    val cr = ctx.contentResolver
    val adb = Settings.Global.getInt(cr, Settings.Global.ADB_ENABLED, 0) == 1
    val dev = Settings.Global.getInt(cr, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1
    val km = ctx.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    val unknownSources = try { ctx.packageManager.canRequestPackageInstalls() } catch (_: Exception) { false }

    return mapOf(
      "screenLock" to (km?.isDeviceSecure ?: false),
      "accessibilityServices" to access,
      "deviceAdmins" to admins,
      "usbDebugging" to adb,
      "developerOptions" to dev,
      "unknownSourcesForThisApp" to unknownSources,
    )
  }
}
