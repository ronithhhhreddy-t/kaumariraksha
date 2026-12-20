// Offline SOS relay, iPhone radio (Core Bluetooth). It only MOVES opaque frames between nearby MOTHER:001 phones:
// fragmentation, CRC, reassembly, NACK/resend (packages/core/src/relay-frames.ts) and signature, expiry, hop,
// replay and rate checks (packages/core/src/relay.ts) all run in JavaScript, identically on Android.
//
//   one GATT service  6D0A0001-…  · "inbox"  6D0A0002-…  write (with response): a central writes data frames
//                                  · "notify" 6D0A0003-…  notify: the peripheral sends NACK frames back
//   central role   scan for the service → connect → discover → subscribe → queued writes, one in flight per peer
//   peripheral     advertise the service UUID → accept writes → emit them to JavaScript
//   restoration    both managers use restore identifiers, so iOS can relaunch the app for relay events
//
// iOS limits (documented, not hidden): in the background iOS moves the service UUID to the "overflow" area, so two
// iPhones that are BOTH in the background usually cannot discover each other; scanning in the background is slower;
// a force-quit app is not relaunched. Off by default — she switches it on.
import CoreBluetooth
import Foundation

final class RelayRadio: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate, CBPeripheralDelegate {
  static let service = CBUUID(string: "6D0A0001-6D6F-7468-6572-303031424C45")
  static let inbox = CBUUID(string: "6D0A0002-6D6F-7468-6572-303031424C45")
  static let notify = CBUUID(string: "6D0A0003-6D6F-7468-6572-303031424C45")

  private var central: CBCentralManager?
  private var peripheralManager: CBPeripheralManager?
  private var notifyChar: CBMutableCharacteristic?
  private var running = false
  private var peers: [UUID: CBPeripheral] = [:]
  private var inboxChars: [UUID: CBCharacteristic] = [:]
  private var subscribers: [UUID: CBCentral] = [:]
  private var readyWaiters: [UUID: [(String?) -> Void]] = [:]
  private var writeQueue: [UUID: [(Data, (String?) -> Void)]] = [:]
  private var inFlight: Set<UUID> = []
  private var notifyBacklog: [(Data, CBCentral)] = []
  private let emit: (String, [String: Any]) -> Void

  init(emit: @escaping (String, [String: Any]) -> Void) { self.emit = emit }

  func start() -> [String: Any] {
    running = true
    if central == nil {
      central = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionRestoreIdentifierKey: "in.mother001.relay.central"])
    } else { beginScan() }
    if peripheralManager == nil {
      peripheralManager = CBPeripheralManager(delegate: self, queue: .main, options: [CBPeripheralManagerOptionRestoreIdentifierKey: "in.mother001.relay.peripheral"])
    } else { beginAdvertising() }
    return state()
  }

  func stop() {
    running = false
    central?.stopScan()
    for p in peers.values where p.state != .disconnected { central?.cancelPeripheralConnection(p) }
    peripheralManager?.stopAdvertising()
    peripheralManager?.removeAllServices()
    notifyChar = nil
    for (_, q) in writeQueue { for (_, done) in q { done("stopped") } }
    writeQueue.removeAll(); inFlight.removeAll(); readyWaiters.removeAll(); inboxChars.removeAll(); subscribers.removeAll(); notifyBacklog.removeAll()
    emit("onRelayState", state())
  }

  func state() -> [String: Any] {
    ["running": running, "central": BleScanner.stateName(central?.state ?? .unknown), "peripheral": BleScanner.stateName(peripheralManager?.state ?? .unknown)]
  }

  /** Largest frame this peer takes in one acknowledged write (ATT MTU − 3); 0 until connected. */
  func maxFrame(_ id: UUID) -> Int { peers[id]?.maximumWriteValueLength(for: .withResponse) ?? 0 }

  // ───────── central: connect on demand, then queued acknowledged writes (one in flight per peer) ─────────
  /** Resolves with the largest frame one write carries once the peer's inbox is found, or an error. */
  func connect(peer: String, done: @escaping (String?, Int) -> Void) {
    guard running, let c = central, c.state == .poweredOn else { return done("bluetooth off", 0) }
    guard let id = UUID(uuidString: peer), let p = peers[id] ?? c.retrievePeripherals(withIdentifiers: [id]).first else { return done("unknown peer", 0) }
    peers[id] = p
    if inboxChars[id] != nil { return done(nil, maxFrame(id)) }
    readyWaiters[id, default: []].append { [weak self] err in done(err, err == nil ? (self?.maxFrame(id) ?? 0) : 0) }
    if p.state == .disconnected { c.connect(p, options: nil) }
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in self?.failWaiters(id, "connect timeout") }
  }

  func write(peer: String, data: Data, done: @escaping (String?) -> Void) {
    connect(peer: peer) { [weak self] err, _ in
      guard let self, err == nil, let id = UUID(uuidString: peer) else { return done(err ?? "relay off") }
      self.writeQueue[id, default: []].append((data, done))
      self.pump(id)
    }
  }

  private func pump(_ id: UUID) {
    guard !inFlight.contains(id), let p = peers[id], let ch = inboxChars[id], let next = writeQueue[id]?.first else { return }
    inFlight.insert(id)
    p.writeValue(next.0, for: ch, type: .withResponse)
    let count = writeQueue[id]?.count ?? 0
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
      guard let self, self.inFlight.contains(id), (self.writeQueue[id]?.count ?? 0) == count else { return }
      self.finishWrite(id, error: "write timeout")
    }
  }

  private func finishWrite(_ id: UUID, error: String?) {
    inFlight.remove(id)
    guard var q = writeQueue[id], !q.isEmpty else { return }
    let head = q.removeFirst(); writeQueue[id] = q
    head.1(error)
    pump(id)
  }

  private func failWaiters(_ id: UUID, _ why: String) {
    guard let w = readyWaiters.removeValue(forKey: id) else { return }
    w.forEach { $0(why) }
  }

  private func beginScan() {
    guard running, central?.state == .poweredOn else { return }
    central?.scanForPeripherals(withServices: [RelayRadio.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
  }

  func centralManagerDidUpdateState(_ c: CBCentralManager) { beginScan(); emit("onRelayState", state()) }

  func centralManager(_ c: CBCentralManager, willRestoreState dict: [String: Any]) {
    for p in (dict[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral]) ?? [] { p.delegate = self; peers[p.identifier] = p }
    running = true
  }

  func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData ad: [String: Any], rssi: NSNumber) {
    peers[p.identifier] = p
    emit("onRelayPeer", ["id": p.identifier.uuidString, "rssi": rssi.intValue])
  }

  func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
    p.delegate = self
    p.discoverServices([RelayRadio.service])
  }

  func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) { failWaiters(p.identifier, "connect failed") }

  func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
    inboxChars.removeValue(forKey: p.identifier)
    if inFlight.contains(p.identifier) { finishWrite(p.identifier, error: "disconnected") }
    failWaiters(p.identifier, "disconnected")
  }

  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard let s = p.services?.first(where: { $0.uuid == RelayRadio.service }) else { return failWaiters(p.identifier, "not a relay phone") }
    p.discoverCharacteristics([RelayRadio.inbox, RelayRadio.notify], for: s)
  }

  func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    for ch in s.characteristics ?? [] {
      if ch.uuid == RelayRadio.inbox { inboxChars[p.identifier] = ch }
      if ch.uuid == RelayRadio.notify { p.setNotifyValue(true, for: ch) }
    }
    if inboxChars[p.identifier] == nil { return failWaiters(p.identifier, "no inbox") }
    readyWaiters.removeValue(forKey: p.identifier)?.forEach { $0(nil) }
  }

  func peripheral(_ p: CBPeripheral, didWriteValueFor ch: CBCharacteristic, error: Error?) {
    finishWrite(p.identifier, error: error.map { _ in "write refused" })
  }

  func peripheral(_ p: CBPeripheral, didUpdateValueFor ch: CBCharacteristic, error: Error?) {
    guard ch.uuid == RelayRadio.notify, let v = ch.value else { return }
    emit("onRelayFrame", ["from": p.identifier.uuidString, "data": v.base64EncodedString(), "via": "notify"])
  }

  // ───────── peripheral: advertise, accept frames, send NACKs back ─────────
  private func beginAdvertising() {
    guard running, let pm = peripheralManager, pm.state == .poweredOn else { return }
    if notifyChar == nil {
      let inbox = CBMutableCharacteristic(type: RelayRadio.inbox, properties: [.write], value: nil, permissions: [.writeable])
      let nack = CBMutableCharacteristic(type: RelayRadio.notify, properties: [.notify], value: nil, permissions: [.readable])
      let svc = CBMutableService(type: RelayRadio.service, primary: true)
      svc.characteristics = [inbox, nack]
      notifyChar = nack
      pm.add(svc)
    }
    if !pm.isAdvertising { pm.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [RelayRadio.service]]) }
  }

  func peripheralManagerDidUpdateState(_ pm: CBPeripheralManager) { beginAdvertising(); emit("onRelayState", state()) }

  func peripheralManager(_ pm: CBPeripheralManager, willRestoreState dict: [String: Any]) {
    for s in (dict[CBPeripheralManagerRestoredStateServicesKey] as? [CBMutableService]) ?? [] where s.uuid == RelayRadio.service {
      notifyChar = s.characteristics?.first(where: { $0.uuid == RelayRadio.notify }) as? CBMutableCharacteristic
    }
    running = true
  }

  func peripheralManager(_ pm: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
    for r in requests where r.characteristic.uuid == RelayRadio.inbox {
      if let v = r.value { emit("onRelayFrame", ["from": r.central.identifier.uuidString, "data": v.base64EncodedString(), "via": "write"]) }
    }
    if let first = requests.first { pm.respond(to: first, withResult: .success) }
  }

  func peripheralManager(_ pm: CBPeripheralManager, central: CBCentral, didSubscribeTo ch: CBCharacteristic) { subscribers[central.identifier] = central }
  func peripheralManager(_ pm: CBPeripheralManager, central: CBCentral, didUnsubscribeFrom ch: CBCharacteristic) { subscribers.removeValue(forKey: central.identifier) }

  func notify(peer: String, data: Data) -> Bool {
    guard let id = UUID(uuidString: peer), let c = subscribers[id], let ch = notifyChar, let pm = peripheralManager else { return false }
    if !pm.updateValue(data, for: ch, onSubscribedCentrals: [c]) { notifyBacklog.append((data, c)) }
    return true
  }

  func peripheralManagerIsReady(toUpdateSubscribers pm: CBPeripheralManager) {
    guard let ch = notifyChar else { return }
    while let (d, c) = notifyBacklog.first {
      if !pm.updateValue(d, for: ch, onSubscribedCentrals: [c]) { return }
      notifyBacklog.removeFirst()
    }
  }
}
