// HealthSession — Walk Home / Commute session (W3). Live sensors run ONLY inside a session the user starts:
// HKWorkoutSession (walking) + HKLiveWorkoutBuilder for live heart rate, Core Motion for movement and a fall
// heuristic, watch GPS for location. Outside a session the watch relies on manual triggers, complications,
// check-ins, the fall API and the phone's own Safe Mode (watchOS does not allow continuous background sensing).
// Every 2 s the readings go through FusionEngine; the engine's decision (not this file) can start a countdown.
import Foundation
import HealthKit
import CoreMotion
import WatchKit

@Observable
final class HealthSession: NSObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
  static let shared = HealthSession()
  let store = HKHealthStore()
  private var session: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private let motion = CMMotionManager()
  private let pedometer = CMPedometer()
  private var fuseTimer: Timer?
  private var endTimer: Timer?

  var running = false
  var heartRate: Double? = nil
  var startedAt: Date? = nil
  var cadence: Double = 0
  var motionEnergy: Double = 0
  var elevatedSince: Date? = nil
  var lastDecision: String = "ignore"
  var lastHrAt: Date? = nil
  private var fallAt: Date? = nil
  private var stillSince: Date? = nil
  private var freefallAt: Date? = nil

  /// Rough cost for the "before you start" screen (measured on Series 10 in docs/TEST_REPORT.md; recheck per model).
  var expectedDrainPerHour: Int { AppModel.shared.context.settings.triggers["kws"] == true ? 14 : 9 }

  func requestAuthorization() async -> Bool {
    guard HKHealthStore.isHealthDataAvailable() else { return false }
    let read: Set<HKObjectType> = [HKQuantityType(.heartRate), HKQuantityType(.restingHeartRate), HKObjectType.workoutType()]
    let share: Set<HKSampleType> = [HKObjectType.workoutType()]
    do { try await store.requestAuthorization(toShare: share, read: read); return true } catch { return false }
  }

  /// Personal baseline from HealthKit resting heart rate (falls back to the phone's calm-minute value).
  func loadBaseline() async -> Double? {
    let type = HKQuantityType(.restingHeartRate)
    return await withCheckedContinuation { cont in
      let q = HKSampleQuery(sampleType: type, predicate: nil, limit: 7, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]) { _, samples, _ in
        let v = (samples as? [HKQuantitySample])?.map { $0.quantity.doubleValue(for: .count().unitDivided(by: .minute())) } ?? []
        cont.resume(returning: v.isEmpty ? nil : v.reduce(0, +) / Double(v.count))
      }
      store.execute(q)
    }
  }

  func start() async {
    guard !running else { return }
    _ = await requestAuthorization()
    if AppModel.shared.context.hrBaseline == nil, let b = await loadBaseline() { AppModel.shared.context.hrBaseline = b }
    let cfg = HKWorkoutConfiguration()
    cfg.activityType = .walking
    cfg.locationType = .outdoor
    do {
      let s = try HKWorkoutSession(healthStore: store, configuration: cfg)
      let b = s.associatedWorkoutBuilder()
      b.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: cfg)
      s.delegate = self; b.delegate = self
      session = s; builder = b
      let now = Date()
      s.startActivity(with: now)
      try await b.beginCollection(at: now)
    } catch {
      AppModel.shared.lastError = "Could not start the session: \(error.localizedDescription)"
    }
    await MainActor.run {
      self.running = true
      self.startedAt = Date()
      self.startMotion()
      PhoneLink.shared.send("walk.start", [:], guaranteed: false)
      self.fuseTimer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in self?.fuse() }
      let limit = AppModel.shared.context.settings.sessionLimitH * 3600
      self.endTimer = Timer.scheduledTimer(withTimeInterval: limit, repeats: false) { _ in
        AppModel.shared.checkIn = ("session-end", AppModel.shared.t("areYouOk"), Date().addingTimeInterval(30))
        Task { await self.stop(save: false) }
      }
    }
  }

  func stop(save: Bool) async {
    guard running else { return }
    fuseTimer?.invalidate(); endTimer?.invalidate()
    motion.stopAccelerometerUpdates(); pedometer.stopUpdates()
    session?.end()
    if let b = builder {
      try? await b.endCollection(at: Date())
      if save { _ = try? await b.finishWorkout() } else { b.discardWorkout() }
    }
    await MainActor.run { self.running = false; self.heartRate = nil; self.startedAt = nil }
    PhoneLink.shared.send("walk.stop", ["saved": save], guaranteed: false)
  }

  private func startMotion() {
    if CMPedometer.isCadenceAvailable() {
      pedometer.startUpdates(from: Date()) { [weak self] d, _ in
        if let c = d?.currentCadence?.doubleValue { DispatchQueue.main.async { self?.cadence = c * 60 } } // steps/s → steps/min
      }
    }
    guard motion.isAccelerometerAvailable else { return }
    motion.accelerometerUpdateInterval = 1.0 / 25
    var window: [Double] = []
    motion.startAccelerometerUpdates(to: .main) { [weak self] data, _ in
      guard let self, let a = data?.acceleration else { return }
      let g = sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
      window.append(abs(g - 1)); if window.count > 50 { window.removeFirst() }
      self.motionEnergy = min(1, window.reduce(0, +) / Double(window.count) * 2.5)
      // fall heuristic: free fall (< 0.3 g) followed within 1 s by an impact (> 2.5 g), then stillness
      if g < 0.3 { self.freefallAt = Date() }
      if g > 2.5, let ff = self.freefallAt, Date().timeIntervalSince(ff) < 1 { self.fallAt = Date(); self.stillSince = nil; AppModel.shared.log.add("Possible fall detected", kind: "warn") }
      if self.fallAt != nil { if self.motionEnergy < 0.05 { self.stillSince = self.stillSince ?? Date() } else { self.stillSince = nil } }
    }
  }

  private func fuse() {
    let model = AppModel.shared
    guard model.sos == nil, model.countdownEndsAt == nil, model.checkIn == nil else { return }
    let baseline = model.context.hrBaseline ?? 72
    if let hr = heartRate, hr > baseline + 40 || hr > 1.5 * baseline { elevatedSince = elevatedSince ?? Date() } else { elevatedSince = nil }
    let lost = fallAt != nil && (lastHrAt.map { Date().timeIntervalSince($0) > 15 } ?? false)
    if lost { model.log.add("Heart-rate samples stopped at \(Date().formatted(date: .omitted, time: .shortened))", kind: "warn") }
    let input = FusionInput(
      motion: MotionInput(fall: fallAt != nil, stillForS: stillSince.map { Date().timeIntervalSince($0) } ?? 0),
      context: ContextInput(night: FusionEngine.isNight()),
      physio: PhysioInput(hr: heartRate, baseline: baseline, elevatedForS: elevatedSince.map { Date().timeIntervalSince($0) } ?? 0, cadence: cadence, motionEnergy: motionEnergy, lostAfterFall: lost))
    let r = FusionEngine.evaluate(input)
    lastDecision = r.decision.rawValue
    switch r.decision {
    case .countdown, .sos: fallAt = nil; SosController.shared.autoTrigger(source: r.kind == .medical ? "fall" : "sound", kind: r.kind)
    case .checkin:
      let medical = r.kind == .medical
      model.checkIn = (UUID().uuidString, medical ? model.t("wFallDetected") + " — " + model.t("areYouOk") : model.t("areYouOk"), Date().addingTimeInterval(30))
      model.pendingKind = r.kind
      Haptics.play(.checkIn)
      if medical { fallAt = nil }
      elevatedSince = nil
    case .ignore: break
    }
    if WKInterfaceDevice.current().batteryLevel > 0, WKInterfaceDevice.current().batteryLevel < 0.10 {
      model.log.add("Watch battery below 10% — session ended, SOS still works", kind: "warn")
      Task { await stop(save: false) }
    }
  }

  // MARK: delegates
  func workoutSession(_ s: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState, from fromState: HKWorkoutSessionState, date: Date) {}
  func workoutSession(_ s: HKWorkoutSession, didFailWithError error: Error) { DispatchQueue.main.async { AppModel.shared.lastError = error.localizedDescription } }
  func workoutBuilderDidCollectEvent(_ b: HKLiveWorkoutBuilder) {}
  func workoutBuilder(_ b: HKLiveWorkoutBuilder, didCollectDataOf types: Set<HKSampleType>) {
    let hrType = HKQuantityType(.heartRate)
    guard types.contains(hrType), let q = b.statistics(for: hrType)?.mostRecentQuantity() else { return }
    let bpm = q.doubleValue(for: .count().unitDivided(by: .minute()))
    DispatchQueue.main.async { self.heartRate = bpm; self.lastHrAt = Date() }
  }
}
