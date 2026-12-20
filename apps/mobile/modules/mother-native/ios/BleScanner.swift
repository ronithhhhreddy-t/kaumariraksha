// Tracker Scan, iPhone side: a plain CoreBluetooth scan that REPORTS advertisements to JavaScript in one-second
// batches. Deciding what is a tracker and whether it follows her happens in packages/core/src/tracker.ts.
// iOS limits (also shown in the app): the scan runs only while the app is open, and iOS hides most Apple Find My
// (AirTag) advertisements from apps, so on iPhone the built-in "AirTag Found Moving With You" alert is the
// reliable check for AirTags; this scan finds Tile, SmartTag, Chipolo, Google and DULT tags.
import CoreBluetooth
import Foundation

final class BleScanner: NSObject, CBCentralManagerDelegate {
  private var central: CBCentralManager?
  private var batch: [String: [String: Any]] = [:]
  private var timer: Timer?
  private var wantScan = false
  private let onBatch: ([[String: Any]]) -> Void
  private let onState: ([String: Any]) -> Void

  init(onBatch: @escaping ([[String: Any]]) -> Void, onState: @escaping ([String: Any]) -> Void) {
    self.onBatch = onBatch
    self.onState = onState
  }

  static func stateName(_ s: CBManagerState) -> String {
    switch s {
    case .poweredOn: return "on"
    case .poweredOff: return "off"
    case .unauthorized: return "denied"
    case .unsupported: return "unsupported"
    case .resetting: return "resetting"
    default: return "unknown"
    }
  }

  func start() -> [String: Any] {
    wantScan = true
    if central == nil { central = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionShowPowerAlertKey: true]) }
    else if central?.state == .poweredOn { begin() }
    if timer == nil {
      timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.flush() }
    }
    return ["running": true, "state": BleScanner.stateName(central?.state ?? .unknown)]
  }

  func stop() {
    wantScan = false
    central?.stopScan()
    timer?.invalidate(); timer = nil
    flush()
    onState(["running": false, "state": BleScanner.stateName(central?.state ?? .unknown)])
  }

  private func begin() {
    central?.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
    onState(["running": true, "state": "on"])
  }

  private func flush() {
    guard !batch.isEmpty else { return }
    let out = Array(batch.values)
    batch.removeAll()
    onBatch(out)
  }

  func centralManagerDidUpdateState(_ c: CBCentralManager) {
    let name = BleScanner.stateName(c.state)
    if c.state == .poweredOn, wantScan { begin() } else { onState(["running": false, "state": name]) }
  }

  func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData ad: [String: Any], rssi RSSI: NSNumber) {
    let rssi = RSSI.intValue
    if rssi == 127 { return } // "not available"
    let id = p.identifier.uuidString
    var services: [String] = (ad[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID])?.map { $0.uuidString } ?? []
    services += (ad[CBAdvertisementDataOverflowServiceUUIDsKey] as? [CBUUID])?.map { $0.uuidString } ?? []
    var serviceData: [String: String] = [:]
    for (k, v) in (ad[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data]) ?? [:] { serviceData[k.uuidString] = BleScanner.hex(v) }
    var manufacturer: [[String: Any]] = []
    if let m = ad[CBAdvertisementDataManufacturerDataKey] as? Data, m.count >= 2 {
      let company = Int(m[m.startIndex]) | (Int(m[m.startIndex + 1]) << 8)
      manufacturer.append(["id": company, "hex": BleScanner.hex(m.dropFirst(2))])
    }
    // Only keep the strongest reading per device per batch.
    if let old = batch[id], let r = old["rssi"] as? Int, r >= rssi { return }
    batch[id] = ["id": id, "name": (ad[CBAdvertisementDataLocalNameKey] as? String) ?? p.name ?? NSNull(), "rssi": rssi,
                 "serviceUuids": services, "serviceData": serviceData, "manufacturer": manufacturer]
  }

  static func hex(_ d: Data) -> String { d.map { String(format: "%02x", $0) }.joined() }
}
