// Distinct haptic patterns so a user who can't look at (or hear) the watch still knows each stage:
// SOS started (3 strong), step done (1 tap), check-in question (rising), countdown (repeating), cancelled.
import WatchKit

enum Haptics {
  enum Pattern { case sosStarted, step, checkIn, countdown, tick, cancelled, holdTick, error }
  static func play(_ p: Pattern) {
    let d = WKInterfaceDevice.current()
    switch p {
    case .sosStarted: d.play(.notification); after(0.35) { d.play(.notification) }; after(0.7) { d.play(.notification) }
    case .step: d.play(.click)
    case .checkIn: d.play(.directionUp); after(0.4) { d.play(.directionUp) }
    case .countdown: d.play(.retry)
    case .tick: d.play(.click)
    case .cancelled: d.play(.success)
    case .holdTick: d.play(.start)
    case .error: d.play(.failure)
    }
  }
  private static func after(_ s: Double, _ f: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) }
}
