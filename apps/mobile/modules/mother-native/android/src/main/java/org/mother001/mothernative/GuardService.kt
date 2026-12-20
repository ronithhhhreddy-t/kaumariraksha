// Keeps MOTHER:001 working while the screen is off: a visible foreground service (types microphone + location) with a
// partial wake lock. Two reasons it runs, shown in its notification: "listening for your help words" (she switched it on)
// and "SOS is active". Android only allows the microphone type to START while the app is open, so after a reboot she has
// to open the app once; the app says so instead of pretending.
package org.mother001.mothernative

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.content.ContextCompat

class GuardService : Service() {
  companion object {
    private const val CHANNEL = "mother001.guard"
    private const val ALERT_CHANNEL = "mother001.alert"
    private const val ID = 43
    private const val ALERT_ID = 44
    @Volatile var running = false; private set
    @Volatile var error: String? = null; private set
    @Volatile var micType = false; private set
    /** the module listens here for the screen going off / on */
    @Volatile var onScreen: ((Boolean) -> Unit)? = null

    fun start(ctx: Context, title: String, text: String, holdCpu: Boolean): Map<String, Any?> {
      error = null
      val i = Intent(ctx, GuardService::class.java).putExtra("title", title).putExtra("text", text).putExtra("cpu", holdCpu)
      try { if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i) } catch (e: Exception) { error = "Android did not allow it from the background" }
      return state(ctx)
    }
    fun stop(ctx: Context) { ctx.stopService(Intent(ctx, GuardService::class.java)) }
    fun screenOn(ctx: Context): Boolean = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive

    fun state(ctx: Context): Map<String, Any?> {
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      val nm = ctx.getSystemService(NotificationManager::class.java)
      return mapOf("running" to running, "error" to error, "microphone" to micType, "screenOn" to pm.isInteractive,
        "batteryUnrestricted" to pm.isIgnoringBatteryOptimizations(ctx.packageName),
        "fullScreen" to (Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent()), "notifications" to nm.areNotificationsEnabled())
    }

    /** Light the screen and bring the app in front of the lock screen: the countdown must be seen. */
    fun alert(ctx: Context, activity: Activity?, title: String, text: String) {
      activity?.runOnUiThread { overLock(activity, true) }
      val nm = ctx.getSystemService(NotificationManager::class.java)
      if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel(ALERT_CHANNEL, "SOS countdown", NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null); lockscreenVisibility = Notification.VISIBILITY_PUBLIC })
      val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, ALERT_CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(ctx)
      val open = openApp(ctx)
      nm.notify(ALERT_ID, b.setSmallIcon(android.R.drawable.stat_sys_warning).setContentTitle(title).setContentText(text).setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setContentIntent(open).setFullScreenIntent(open, true).build())
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      @Suppress("DEPRECATION")
      pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE, "mother001:alert").acquire(8_000)
    }
    fun clearAlert(ctx: Context, activity: Activity?) {
      ctx.getSystemService(NotificationManager::class.java).cancel(ALERT_ID)
      activity?.runOnUiThread { overLock(activity, false) }
    }
    private fun overLock(a: Activity, on: Boolean) { if (Build.VERSION.SDK_INT >= 27) { a.setShowWhenLocked(on); a.setTurnScreenOn(on) } }
    private fun openApp(ctx: Context): PendingIntent {
      val i = (ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: Intent()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      return PendingIntent.getActivity(ctx, 7, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
  }

  private var cpu: PowerManager.WakeLock? = null
  private var always = false
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(c: Context?, i: Intent?) {
      val off = i?.action == Intent.ACTION_SCREEN_OFF
      hold(off || always)
      onScreen?.invoke(!off)
    }
  }

  private fun hold(on: Boolean) {
    val l = cpu ?: (getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mother001:guard").apply { setReferenceCounted(false) }.also { cpu = it }
    if (on) @Suppress("WakelockTimeout") l.acquire() else if (l.isHeld) l.release()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    registerReceiver(screen, IntentFilter().apply { addAction(Intent.ACTION_SCREEN_OFF); addAction(Intent.ACTION_SCREEN_ON) })
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel(CHANNEL, "Protection running", NotificationManager.IMPORTANCE_LOW))
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
    val n = b.setSmallIcon(android.R.drawable.ic_lock_idle_lock).setContentTitle(intent?.getStringExtra("title") ?: "MOTHER:001").setContentText(intent?.getStringExtra("text") ?: "")
      .setOngoing(true).setContentIntent(openApp(this)).build()
    fun ok(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED
    val mic = ok(Manifest.permission.RECORD_AUDIO)
    val loc = ok(Manifest.permission.ACCESS_FINE_LOCATION) || ok(Manifest.permission.ACCESS_COARSE_LOCATION)
    val m = if (Build.VERSION.SDK_INT >= 30 && mic) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0
    val l = if (Build.VERSION.SDK_INT >= 29 && loc) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
    // started from the background (an SOS with listening off): Android refuses the while-in-use types, so fall back step by step
    var started = false
    for (type in listOf(m or l, l, 0).distinct()) {
      if (type == 0 && Build.VERSION.SDK_INT >= 34) break
      try { if (Build.VERSION.SDK_INT >= 29 && type != 0) startForeground(ID, n, type) else startForeground(ID, n); started = true; micType = (type and m) != 0 && m != 0; error = null; break }
      catch (e: Exception) { error = "Android did not allow the background service (${e.javaClass.simpleName})" }
    }
    running = started
    if (!started) { stopSelf(); return START_NOT_STICKY }
    always = intent?.getBooleanExtra("cpu", false) ?: false
    hold(always || !screenOn(this))
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    micType = false
    try { unregisterReceiver(screen) } catch (_: Exception) {}
    hold(false)
    super.onDestroy()
  }
}
