// Offline SOS relay, Android radio. Same wire contract as the iPhone (RelayRadio.swift): one GATT service, an
// "inbox" characteristic that centrals WRITE data frames to (acknowledged writes), a "notify" characteristic the
// peripheral uses to send NACK frames back. It only moves opaque frames: fragmentation, CRC, reassembly, NACK
// resends (packages/core/src/relay-frames.ts) and signature / expiry / hop / replay / rate checks
// (packages/core/src/relay.ts) run in JavaScript. Needs BLUETOOTH_SCAN, _ADVERTISE and _CONNECT (Android 12+);
// RelayService keeps the process alive as a "connected device" foreground service while relaying is on.
package org.mother001.mothernative

import android.annotation.SuppressLint
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Base64
import java.util.UUID

@SuppressLint("MissingPermission")
class RelayRadio(private val context: Context, private val emit: (String, Map<String, Any?>) -> Unit) {
  companion object {
    val SERVICE: UUID = UUID.fromString("6D0A0001-6D6F-7468-6572-303031424C45")
    val INBOX: UUID = UUID.fromString("6D0A0002-6D6F-7468-6572-303031424C45")
    val NOTIFY: UUID = UUID.fromString("6D0A0003-6D6F-7468-6572-303031424C45")
    val CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
  }

  private val main = Handler(Looper.getMainLooper())
  private val manager get() = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
  private val adapter get() = manager?.adapter
  private var running = false
  private var server: BluetoothGattServer? = null
  private var notifyChar: BluetoothGattCharacteristic? = null
  private val subscribers = HashMap<String, BluetoothDevice>()
  private val gatts = HashMap<String, BluetoothGatt>()
  private val inboxChars = HashMap<String, BluetoothGattCharacteristic>()
  private val mtus = HashMap<String, Int>()
  private val readyWaiters = HashMap<String, MutableList<(String?) -> Unit>>()
  private val queues = HashMap<String, ArrayDeque<Pair<ByteArray, (String?) -> Unit>>>()
  private val inFlight = HashSet<String>()

  fun state(): Map<String, Any?> = mapOf("running" to running, "central" to radioState(), "peripheral" to radioState())
  private fun radioState() = when { adapter == null -> "unsupported"; adapter?.isEnabled != true -> "off"; else -> "on" }

  fun start(): Map<String, Any?> {
    if (radioState() != "on") return state()
    running = true
    try {
      openServer(); advertise(); scan()
      RelayService.start(context)
    } catch (e: SecurityException) {
      running = false
      return state() + ("error" to "bluetooth permission denied")
    }
    emit("onRelayState", state())
    return state()
  }

  fun stop() {
    running = false
    try {
      adapter?.bluetoothLeScanner?.stopScan(scanCallback)
      adapter?.bluetoothLeAdvertiser?.stopAdvertising(advertiseCallback)
      gatts.values.forEach { it.close() }
      server?.close()
    } catch (_: SecurityException) {}
    server = null; notifyChar = null
    queues.values.forEach { q -> q.forEach { it.second("stopped") } }
    gatts.clear(); inboxChars.clear(); mtus.clear(); subscribers.clear(); queues.clear(); inFlight.clear(); readyWaiters.clear()
    RelayService.stop(context)
    emit("onRelayState", state())
  }

  // ───────── peripheral: GATT server + advertising ─────────
  private fun openServer() {
    if (server != null) return
    val s = manager?.openGattServer(context, serverCallback) ?: return
    val svc = BluetoothGattService(SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY)
    svc.addCharacteristic(BluetoothGattCharacteristic(INBOX, BluetoothGattCharacteristic.PROPERTY_WRITE, BluetoothGattCharacteristic.PERMISSION_WRITE))
    val n = BluetoothGattCharacteristic(NOTIFY, BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_READ)
    n.addDescriptor(BluetoothGattDescriptor(CCCD, BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE))
    svc.addCharacteristic(n)
    s.addService(svc)
    server = s; notifyChar = n
  }

  private val advertiseCallback = object : AdvertiseCallback() {
    override fun onStartFailure(errorCode: Int) { emit("onRelayState", state() + ("error" to "advertise failed ($errorCode)")) }
  }
  private fun advertise() {
    val adv = adapter?.bluetoothLeAdvertiser ?: return
    val settings = AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
      .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM).setConnectable(true).build()
    val data = AdvertiseData.Builder().addServiceUuid(ParcelUuid(SERVICE)).setIncludeDeviceName(false).build()
    adv.startAdvertising(settings, data, advertiseCallback)
  }

  private val serverCallback = object : BluetoothGattServerCallback() {
    override fun onCharacteristicWriteRequest(device: BluetoothDevice, requestId: Int, ch: BluetoothGattCharacteristic, prepared: Boolean, responseNeeded: Boolean, offset: Int, value: ByteArray?) {
      val ok = ch.uuid == INBOX && value != null && offset == 0
      if (ok) main.post { emit("onRelayFrame", mapOf("from" to device.address, "data" to Base64.encodeToString(value, Base64.NO_WRAP), "via" to "write")) }
      if (responseNeeded) try { server?.sendResponse(device, requestId, if (ok) BluetoothGatt.GATT_SUCCESS else BluetoothGatt.GATT_FAILURE, 0, null) } catch (_: SecurityException) {}
    }
    override fun onDescriptorWriteRequest(device: BluetoothDevice, requestId: Int, d: BluetoothGattDescriptor, prepared: Boolean, responseNeeded: Boolean, offset: Int, value: ByteArray?) {
      if (d.uuid == CCCD) main.post { if (value?.contentEquals(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == true) subscribers[device.address] = device else subscribers.remove(device.address) }
      if (responseNeeded) try { server?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null) } catch (_: SecurityException) {}
    }
    override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
      if (newState == BluetoothProfile.STATE_DISCONNECTED) main.post { subscribers.remove(device.address) }
    }
  }

  @Suppress("DEPRECATION")
  fun notify(peer: String, data: ByteArray): Boolean {
    val d = subscribers[peer] ?: return false
    val ch = notifyChar ?: return false
    val s = server ?: return false
    return try {
      if (Build.VERSION.SDK_INT >= 33) s.notifyCharacteristicChanged(d, ch, false, data) == BluetoothStatusCodes.SUCCESS
      else { ch.value = data; s.notifyCharacteristicChanged(d, ch, false) }
    } catch (_: SecurityException) { false }
  }

  // ───────── central: scan, connect, MTU, discover, subscribe, queued acknowledged writes ─────────
  private val scanCallback = object : ScanCallback() {
    override fun onScanResult(type: Int, r: ScanResult) { emit("onRelayPeer", mapOf("id" to r.device.address, "rssi" to r.rssi)) }
    override fun onScanFailed(errorCode: Int) { emit("onRelayState", state() + ("error" to "scan failed ($errorCode)")) }
  }
  private fun scan() {
    val filters = listOf(ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build())
    val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build()
    adapter?.bluetoothLeScanner?.startScan(filters, settings, scanCallback)
  }

  /** Largest frame one write carries to this peer (negotiated ATT MTU − 3); 20 before negotiation. */
  fun maxFrame(peer: String) = (mtus[peer] ?: 23) - 3

  /** Connect on demand; resolves with the largest frame one write carries once the peer's inbox is found. */
  fun connect(peer: String, done: (String?, Int) -> Unit) {
    if (!running) return done("relay off", 0)
    if (inboxChars.containsKey(peer)) return done(null, maxFrame(peer))
    readyWaiters.getOrPut(peer) { mutableListOf() }.add { err -> done(err, if (err == null) maxFrame(peer) else 0) }
    if (!gatts.containsKey(peer)) {
      val device = try { adapter?.getRemoteDevice(peer) } catch (_: IllegalArgumentException) { null } ?: return failWaiters(peer, "unknown peer")
      gatts[peer] = device.connectGatt(context, false, gattCallback, BluetoothDevice.TRANSPORT_LE)
    }
    main.postDelayed({ failWaiters(peer, "connect timeout") }, 8000)
  }

  fun write(peer: String, data: ByteArray, done: (String?) -> Unit) {
    connect(peer) { err, _ ->
      if (err != null) return@connect done(err)
      queues.getOrPut(peer) { ArrayDeque() }.add(data to done)
      pump(peer)
    }
  }

  private fun failWaiters(peer: String, why: String) { readyWaiters.remove(peer)?.forEach { it(why) } }

  @Suppress("DEPRECATION")
  private fun pump(peer: String) {
    if (inFlight.contains(peer)) return
    val g = gatts[peer] ?: return
    val ch = inboxChars[peer] ?: return
    val next = queues[peer]?.firstOrNull() ?: return
    inFlight.add(peer)
    val started = try {
      if (Build.VERSION.SDK_INT >= 33) g.writeCharacteristic(ch, next.first, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothStatusCodes.SUCCESS
      else { ch.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT; ch.value = next.first; g.writeCharacteristic(ch) }
    } catch (_: SecurityException) { false }
    if (!started) { finishWrite(peer, "write not started"); return }
    val head = next
    main.postDelayed({ if (inFlight.contains(peer) && queues[peer]?.firstOrNull() === head) finishWrite(peer, "write timeout") }, 5000)
  }

  private fun finishWrite(peer: String, error: String?) {
    inFlight.remove(peer)
    val head = queues[peer]?.removeFirstOrNull() ?: return
    head.second(error)
    pump(peer)
  }

  private val gattCallback = object : BluetoothGattCallback() {
    override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) = main.post {
      val id = g.device.address
      if (newState == BluetoothProfile.STATE_CONNECTED) { try { if (!g.requestMtu(517)) g.discoverServices() } catch (_: SecurityException) {} }
      else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
        inboxChars.remove(id); mtus.remove(id); gatts.remove(id)?.close()
        if (inFlight.contains(id)) finishWrite(id, "disconnected")
        queues.remove(id)?.forEach { it.second("disconnected") }
        failWaiters(id, "disconnected")
      }
    }.let {}
    override fun onMtuChanged(g: BluetoothGatt, mtu: Int, status: Int) = main.post {
      if (status == BluetoothGatt.GATT_SUCCESS) mtus[g.device.address] = mtu
      try { g.discoverServices() } catch (_: SecurityException) {}
    }.let {}
    @Suppress("DEPRECATION")
    override fun onServicesDiscovered(g: BluetoothGatt, status: Int) = main.post {
      val id = g.device.address
      val svc = g.getService(SERVICE) ?: return@post failWaiters(id, "not a relay phone")
      val inbox = svc.getCharacteristic(INBOX) ?: return@post failWaiters(id, "no inbox")
      inboxChars[id] = inbox
      svc.getCharacteristic(NOTIFY)?.let { n ->
        try {
          g.setCharacteristicNotification(n, true)
          n.getDescriptor(CCCD)?.let { d ->
            if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
            else { d.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE; g.writeDescriptor(d) }
          }
        } catch (_: SecurityException) {}
      }
      readyWaiters.remove(id)?.forEach { it(null) }
    }.let {}
    override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) = main.post { pump(g.device.address) }.let {}
    override fun onCharacteristicWrite(g: BluetoothGatt, ch: BluetoothGattCharacteristic, status: Int) = main.post {
      finishWrite(g.device.address, if (status == BluetoothGatt.GATT_SUCCESS) null else "write refused ($status)")
    }.let {}
    override fun onCharacteristicChanged(g: BluetoothGatt, ch: BluetoothGattCharacteristic, value: ByteArray) = main.post {
      if (ch.uuid == NOTIFY) emit("onRelayFrame", mapOf("from" to g.device.address, "data" to Base64.encodeToString(value, Base64.NO_WRAP), "via" to "notify"))
    }.let {}
    @Deprecated("Android 12 and older")
    @Suppress("DEPRECATION")
    override fun onCharacteristicChanged(g: BluetoothGatt, ch: BluetoothGattCharacteristic) {
      if (Build.VERSION.SDK_INT < 33) { val v = ch.value ?: return; onCharacteristicChanged(g, ch, v) }
    }
  }
}
