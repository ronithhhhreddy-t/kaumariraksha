// Keeps the app process alive while the SOS relay is switched on (Android stops background Bluetooth otherwise).
// A visible, ongoing notification says the relay is on; it holds no data. Type "connectedDevice" (Android 14+).
package org.mother001.mothernative

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

class RelayService : Service() {
  companion object {
    private const val CHANNEL = "mother001.relay"
    fun start(ctx: Context) {
      val i = Intent(ctx, RelayService::class.java)
      try { if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i) } catch (_: Exception) { /* not allowed from the background: relay still runs while the app is open */ }
    }
    fun stop(ctx: Context) { ctx.stopService(Intent(ctx, RelayService::class.java)) }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel(CHANNEL, "SOS relay", NotificationManager.IMPORTANCE_LOW))
    @Suppress("DEPRECATION")
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
    val n = b.setSmallIcon(android.R.drawable.stat_sys_data_bluetooth).setContentTitle("SOS relay is on")
      .setContentText("Passing encrypted SOS alerts between nearby MOTHER:001 phones").setOngoing(true).build()
    try {
      if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE) else startForeground(42, n)
    } catch (_: Exception) { stopSelf() }
    return START_NOT_STICKY
  }
}
