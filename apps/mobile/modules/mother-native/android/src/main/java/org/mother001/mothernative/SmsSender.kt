// R1.3: Android native SmsManager sender with honest per-contact status callbacks.
// Never claims "delivered" when only queued or sent to the modem/carrier.
// Handles: SEND_SMS permission check, airplane mode, missing SIM, no cellular service,
// dual-SIM default subscription, multipart SMS, invalid numbers, duplicate prevention, retry.
package org.mother001.mothernative

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

class SmsSender(
  private val ctx: Context,
  private val emit: (String, Map<String, Any?>) -> Unit,
) {
  private val sentKeys = ConcurrentHashMap.newKeySet<String>()
  private val requestCounter = AtomicInteger(1000)
  private var registered = false
  /** parts of one text still to be confirmed: a long text counts as sent / delivered only when every part is */
  private val sentLeft = ConcurrentHashMap<String, Int>()
  private val deliveredLeft = ConcurrentHashMap<String, Int>()

  private val sentAction = "${ctx.packageName}.MOTHER_SMS_SENT"
  private val deliveredAction = "${ctx.packageName}.MOTHER_SMS_DELIVERED"

  private val receiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (intent == null) return
      val key = intent.getStringExtra("key") ?: return
      val phone = intent.getStringExtra("phone") ?: ""
      val name = intent.getStringExtra("name") ?: ""

      when (intent.action) {
        sentAction -> {
          if (resultCode == Activity.RESULT_OK) {
            val left = (sentLeft[key] ?: 1) - 1; sentLeft[key] = left
            if (left > 0) return
            emit("onSmsStatus", mapOf(
              "key" to key, "phone" to phone, "name" to name,
              "status" to "sent_to_carrier",
              "detail" to "Sent to the phone network (no delivery report yet)",
              "at" to System.currentTimeMillis().toDouble(),
            ))
          } else {
            val reason = when (resultCode) {
              SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "Generic radio/carrier failure"
              SmsManager.RESULT_ERROR_NO_SERVICE -> "No cellular service"
              SmsManager.RESULT_ERROR_NULL_PDU -> "Null PDU"
              SmsManager.RESULT_ERROR_RADIO_OFF -> "Cellular radio off (airplane mode)"
              SmsManager.RESULT_ERROR_SHORT_CODE_NOT_ALLOWED -> "Short code not allowed"
              else -> "SMS send error code $resultCode"
            }
            sentKeys.remove(key) // allow retry on failure
            emit("onSmsStatus", mapOf(
              "key" to key, "phone" to phone, "name" to name,
              "status" to "failed", "detail" to reason,
              "at" to System.currentTimeMillis().toDouble(),
            ))
          }
        }
        deliveredAction -> {
          val ok = resultCode == Activity.RESULT_OK
          if (ok) { val left = (deliveredLeft[key] ?: 1) - 1; deliveredLeft[key] = left; if (left > 0) return }
          emit("onSmsStatus", mapOf(
            "key" to key, "phone" to phone, "name" to name,
            "status" to if (ok) "delivered" else "failed",
            "detail" to if (ok) "Delivery report confirmed by carrier" else "Carrier reported undelivered",
            "at" to System.currentTimeMillis().toDouble(),
          ))
        }
      }
    }
  }

  private fun ensureReceiver() {
    if (registered) return
    val filter = IntentFilter().apply {
      addAction(sentAction)
      addAction(deliveredAction)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      ctx.registerReceiver(receiver, filter)
    }
    registered = true
  }

  fun dispose() {
    if (!registered) return
    try { ctx.unregisterReceiver(receiver) } catch (_: Exception) {}
    registered = false
  }

  fun hasPermission(): Boolean =
    ContextCompat.checkSelfPermission(ctx, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED

  @SuppressLint("MissingPermission")
  fun telephonyStatus(): Map<String, Any?> {
    val airplane = try {
      Settings.Global.getInt(ctx.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) != 0
    } catch (_: Exception) { false }
    val tm = ctx.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
    val simState = tm?.simState ?: TelephonyManager.SIM_STATE_UNKNOWN
    val slotStates = mutableListOf<Int>()
    var anySlotReady = simState == TelephonyManager.SIM_STATE_READY
    if (tm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val count = try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) tm.activeModemCount else @Suppress("DEPRECATION") tm.phoneCount
      } catch (_: Exception) { 1 }
      for (slot in 0 until maxOf(1, count)) {
        val st = try { tm.getSimState(slot) } catch (_: Exception) { TelephonyManager.SIM_STATE_UNKNOWN }
        slotStates.add(st)
        if (st == TelephonyManager.SIM_STATE_READY) anySlotReady = true
      }
    }
    val defaultSmsSubId = SubscriptionManager.getDefaultSmsSubscriptionId()
    val hasActiveSub = defaultSmsSubId != SubscriptionManager.INVALID_SUBSCRIPTION_ID
    // On dual-SIM OxygenOS/Android devices, default slot 0 can report ABSENT/UNKNOWN while SIM 2 / eSIM is active.
    val hasSim = anySlotReady || hasActiveSub
    val serviceState = try { tm?.serviceState?.state ?: -1 } catch (_: SecurityException) { -1 }
    val perm = hasPermission()
    // No READ_PHONE_STATE (blocked in app.config): registration is read from the operator code, which needs no permission
    val operator = try { tm?.networkOperator.orEmpty() } catch (_: Exception) { "" }
    val cm = ctx.getSystemService(android.net.ConnectivityManager::class.java)
    val caps = try { cm?.getNetworkCapabilities(cm.activeNetwork) } catch (_: Exception) { null }
    val wifi = caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) == true
    val cellData = caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) == true
    val internet = caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
    val cellular = when {
      airplane -> "off"
      serviceState == android.telephony.ServiceState.STATE_IN_SERVICE || operator.isNotEmpty() -> "in_service"
      serviceState == android.telephony.ServiceState.STATE_EMERGENCY_ONLY -> "emergency_only"
      serviceState == android.telephony.ServiceState.STATE_POWER_OFF -> "off"
      !hasSim -> "no_sim"
      else -> "no_service"
    }
    return mapOf(
      "permissionGranted" to perm,
      "airplaneMode" to airplane,
      "hasSim" to hasSim,
      "simState" to simState,
      "slotStates" to slotStates,
      "defaultSmsSubId" to defaultSmsSubId,
      "serviceState" to serviceState,
      // Allow SmsManager to attempt when permission is granted & airplane mode is off (even if OEM hides simState)
      "canSendSms" to (perm && !airplane && (hasSim || simState == TelephonyManager.SIM_STATE_UNKNOWN)),
      // can text by itself once the radio is back (airplane mode only delays it)
      "smsCapable" to (perm && (hasSim || simState == TelephonyManager.SIM_STATE_UNKNOWN) && ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY_MESSAGING)),
      "cellular" to cellular,
      "wifi" to wifi,
      "cellularData" to cellData,
      "internet" to internet,
      // Android lets the phone's own dialler call 112 even in airplane mode or with no SIM; an app can only open it
      "emergencyDialler" to ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY),
    )
  }

  @SuppressLint("MissingPermission")
  private fun resolveSmsManager(subscriptionId: Int?): SmsManager {
    val defaultId = subscriptionId ?: SubscriptionManager.getDefaultSmsSubscriptionId()
    val subId = if (defaultId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
      defaultId
    } else {
      try {
        val sm = ctx.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE) as? SubscriptionManager
        sm?.activeSubscriptionInfoList?.firstOrNull()?.subscriptionId ?: SubscriptionManager.INVALID_SUBSCRIPTION_ID
      } catch (_: Exception) {
        SubscriptionManager.INVALID_SUBSCRIPTION_ID
      }
    }
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val base = ctx.getSystemService(SmsManager::class.java)
      if (subId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) base.createForSubscriptionId(subId) else base
    } else {
      @Suppress("DEPRECATION")
      if (subId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) SmsManager.getSmsManagerForSubscriptionId(subId) else SmsManager.getDefault()
    }
  }

  /**
   * Sends SMS to up to 10 validated contacts. Each contact may carry its own `key` (incident:step:phone). Returns immediate per-contact dispatch results
   * (`queued` or `failed`), followed asynchronously by `onSmsStatus` callbacks for
   * `sent_to_carrier`, `delivered`, or `failed`.
   */
  fun sendBatch(
    incidentId: String,
    message: String,
    contacts: List<Map<String, Any?>>,
    retryFailed: Boolean = false,
    subscriptionId: Int? = null,
  ): List<Map<String, Any?>> {
    ensureReceiver()
    val status = telephonyStatus()
    val results = mutableListOf<Map<String, Any?>>()

    val preError: String? = when {
      status["permissionGranted"] != true -> "SEND_SMS permission denied"
      status["airplaneMode"] == true -> "Airplane mode is enabled — cellular radio is off"
      status["hasSim"] != true && (status["simState"] as? Int) != TelephonyManager.SIM_STATE_UNKNOWN -> "No ready SIM card detected"
      else -> null
    }

    val smsManager = if (preError == null) resolveSmsManager(subscriptionId) else null

    for (raw in contacts.take(10)) {
      val name = (raw["name"] as? String)?.trim().orEmpty().ifEmpty { "Contact" }
      val phone = (raw["phone"] as? String)?.trim().orEmpty()
      val key = (raw["key"] as? String)?.ifEmpty { null } ?: "$incidentId:$phone"

      if (!phone.matches(Regex("^\\+?[0-9]{10,15}$"))) {
        results.add(mapOf("key" to key, "name" to name, "phone" to phone, "status" to "failed", "detail" to "Invalid phone number", "at" to System.currentTimeMillis().toDouble()))
        continue
      }
      if (preError != null || smsManager == null) {
        results.add(mapOf("key" to key, "name" to name, "phone" to phone, "status" to "failed", "detail" to (preError ?: "SMS unavailable"), "at" to System.currentTimeMillis().toDouble()))
        continue
      }
      if (!retryFailed && sentKeys.contains(key)) {
        results.add(mapOf("key" to key, "name" to name, "phone" to phone, "status" to "skipped", "detail" to "Duplicate prevented for this incident", "at" to System.currentTimeMillis().toDouble()))
        continue
      }

      try {
        sentKeys.add(key)
        val parts = smsManager.divideMessage(message)
        sentLeft[key] = parts.size; deliveredLeft[key] = parts.size
        val sentIntents = ArrayList<PendingIntent>(parts.size)
        val deliveredIntents = ArrayList<PendingIntent>(parts.size)

        for (i in parts.indices) {
          val sIntent = Intent(sentAction).apply {
            `package` = ctx.packageName
            putExtra("key", key); putExtra("phone", phone); putExtra("name", name)
            putExtra("partIndex", i); putExtra("partCount", parts.size)
          }
          val dIntent = Intent(deliveredAction).apply {
            `package` = ctx.packageName
            putExtra("key", key); putExtra("phone", phone); putExtra("name", name)
            putExtra("partIndex", i); putExtra("partCount", parts.size)
          }
          val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
          sentIntents.add(PendingIntent.getBroadcast(ctx, requestCounter.incrementAndGet(), sIntent, flags))
          deliveredIntents.add(PendingIntent.getBroadcast(ctx, requestCounter.incrementAndGet(), dIntent, flags))
        }

        if (parts.size > 1) {
          smsManager.sendMultipartTextMessage(phone, null, parts, sentIntents, deliveredIntents)
        } else {
          smsManager.sendTextMessage(phone, null, parts[0], sentIntents[0], deliveredIntents[0])
        }

        val queuedItem = mapOf(
          "key" to key, "name" to name, "phone" to phone,
          "status" to "queued",
          "detail" to if (parts.size > 1) "Queued (${parts.size} parts) with Android SmsManager" else "Queued with Android SmsManager",
          "at" to System.currentTimeMillis().toDouble(),
        )
        results.add(queuedItem)
        emit("onSmsStatus", queuedItem)
      } catch (e: SecurityException) {
        sentKeys.remove(key)
        results.add(mapOf("key" to key, "name" to name, "phone" to phone, "status" to "failed", "detail" to "SEND_SMS permission denied by OS", "at" to System.currentTimeMillis().toDouble()))
      } catch (e: Exception) {
        sentKeys.remove(key)
        results.add(mapOf("key" to key, "name" to name, "phone" to phone, "status" to "failed", "detail" to (e.message ?: "SmsManager send failed"), "at" to System.currentTimeMillis().toDouble()))
      }
    }
    return results
  }

  fun clearIncident(incidentId: String) {
    sentKeys.removeIf { it.startsWith("$incidentId:") }
  }
}
