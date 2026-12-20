// Tracker Scan, Android side: a plain Bluetooth LE scan that REPORTS advertisements to JavaScript in one-second
// batches. Deciding what is a tracker and whether it follows her happens in packages/core/src/tracker.ts.
// Needs BLUETOOTH_SCAN (Android 12+) or location (Android 11 and older); the JS asks for them first.
package org.mother001.mothernative

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Handler
import android.os.Looper

class BleTrackerScanner(
  private val context: Context,
  private val onBatch: (List<Map<String, Any?>>) -> Unit,
  private val onState: (Map<String, Any?>) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private val batch = HashMap<String, Map<String, Any?>>()
  private var running = false

  private val adapter get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  fun state(): String = when {
    adapter == null -> "unsupported"
    adapter?.isEnabled != true -> "off"
    else -> "on"
  }

  private val callback = object : ScanCallback() {
    override fun onScanResult(callbackType: Int, result: ScanResult) = record(result)
    override fun onBatchScanResults(results: MutableList<ScanResult>) { results.forEach { record(it) } }
    override fun onScanFailed(errorCode: Int) {
      running = false
      onState(mapOf("running" to false, "state" to state(), "error" to "scan failed ($errorCode)"))
    }
  }

  private val flushTask = object : Runnable {
    override fun run() {
      val out = synchronized(batch) { val o = batch.values.toList(); batch.clear(); o }
      if (out.isNotEmpty()) onBatch(out)
      if (running) main.postDelayed(this, 1000)
    }
  }

  @SuppressLint("MissingPermission")
  fun start(): Map<String, Any?> {
    val st = state()
    if (st != "on") return mapOf("running" to false, "state" to st)
    val scanner = adapter?.bluetoothLeScanner ?: return mapOf("running" to false, "state" to "off")
    if (running) return mapOf("running" to true, "state" to st)
    val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).setReportDelay(0).build()
    try {
      scanner.startScan(null, settings, callback)
    } catch (e: SecurityException) {
      return mapOf("running" to false, "state" to "denied")
    }
    running = true
    main.postDelayed(flushTask, 1000)
    onState(mapOf("running" to true, "state" to st))
    return mapOf("running" to true, "state" to st)
  }

  @SuppressLint("MissingPermission")
  fun stop() {
    if (running) try { adapter?.bluetoothLeScanner?.stopScan(callback) } catch (_: SecurityException) {}
    running = false
    main.removeCallbacks(flushTask)
    flushTask.run()
    onState(mapOf("running" to false, "state" to state()))
  }

  @SuppressLint("MissingPermission")
  private fun record(r: ScanResult) {
    val id = r.device?.address ?: return
    val rec = r.scanRecord
    val services = rec?.serviceUuids?.map { it.uuid.toString() } ?: emptyList()
    val serviceData = HashMap<String, String>()
    rec?.serviceData?.forEach { (k, v) -> serviceData[k.uuid.toString()] = hex(v) }
    val manufacturer = ArrayList<Map<String, Any>>()
    val m = rec?.manufacturerSpecificData
    if (m != null) for (i in 0 until m.size()) manufacturer.add(mapOf("id" to m.keyAt(i), "hex" to hex(m.valueAt(i))))
    val name = try { rec?.deviceName ?: r.device?.name } catch (_: SecurityException) { rec?.deviceName }
    synchronized(batch) {
      val old = batch[id]
      if (old != null && (old["rssi"] as Int) >= r.rssi) return
      batch[id] = mapOf("id" to id, "name" to name, "rssi" to r.rssi, "serviceUuids" to services,
        "serviceData" to serviceData, "manufacturer" to manufacturer)
    }
  }

  private fun hex(b: ByteArray?): String = b?.joinToString("") { "%02x".format(it) } ?: ""
}
