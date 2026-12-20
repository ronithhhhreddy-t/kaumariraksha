// R2.2: Reliable offline vaccine & ANC reminder scheduling using Android WorkManager.
// Deduplicates by unique work name, checks notification permission before posting,
// survives app updates and reboots automatically via WorkManager's internal SQLite store.
package org.mother001.mothernative

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

class VaccineReminderWorker(
  private val ctx: Context,
  params: WorkerParameters,
) : Worker(ctx, params) {
  override fun doWork(): Result {
    val id = inputData.getString("reminderId") ?: return Result.failure()
    val title = inputData.getString("title") ?: "Kaumari Raksha — Vaccination Reminder"
    val body = inputData.getString("body") ?: "A scheduled vaccination is due in 2 days."

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return Result.success() // permission denied; do not crash or spin-retry
    }

    ensureChannel(ctx)
    val notification = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .build()

    NotificationManagerCompat.from(ctx).notify(id.hashCode(), notification)
    return Result.success()
  }

  companion object {
    const val CHANNEL_ID = "kaumari_care_reminders"
    const val TAG = "kaumari_vaccine_reminder"

    private fun ensureChannel(ctx: Context) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val mgr = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (mgr.getNotificationChannel(CHANNEL_ID) == null) {
          val ch = NotificationChannel(CHANNEL_ID, "Maternal & Child Care Reminders", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Offline vaccination, ANC and Td reminders (2 days before and on the due day)."
          }
          mgr.createNotificationChannel(ch)
        }
      }
    }

    fun scheduleBatch(ctx: Context, reminders: List<Map<String, Any?>>): Map<String, Any?> {
      val wm = WorkManager.getInstance(ctx)
      val now = System.currentTimeMillis()
      var scheduled = 0
      var skippedPast = 0
      for (item in reminders) {
        val id = (item["id"] as? String)?.trim().orEmpty()
        if (id.isEmpty()) continue
        val triggerAt = (item["at"] as? Number)?.toLong() ?: continue
        val delayMs = triggerAt - now
        if (delayMs <= 0L) {
          skippedPast++
          continue
        }
        val data = Data.Builder()
          .putString("reminderId", id)
          .putString("title", (item["title"] as? String) ?: "Kaumari Raksha")
          .putString("body", (item["body"] as? String) ?: "Care reminder")
          .build()
        val req = OneTimeWorkRequestBuilder<VaccineReminderWorker>()
          .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
          .setInputData(data)
          .addTag(TAG)
          .build()
        wm.enqueueUniqueWork("kr_rem_$id", ExistingWorkPolicy.REPLACE, req)
        scheduled++
      }
      return mapOf("scheduled" to scheduled, "skippedPast" to skippedPast, "engine" to "workmanager")
    }

    fun cancelIds(ctx: Context, ids: List<String>): Int {
      val wm = WorkManager.getInstance(ctx)
      ids.filter { it.isNotBlank() }.forEach { wm.cancelUniqueWork("kr_rem_$it") }
      return ids.size
    }

    fun cancelAll(ctx: Context): Boolean {
      WorkManager.getInstance(ctx).cancelAllWorkByTag(TAG)
      return true
    }
  }
}
