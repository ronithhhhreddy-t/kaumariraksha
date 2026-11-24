// Home: the big hold-to-SOS ring. Hold 3 s; the ring fills with a haptic tick every second. A short tap
// does nothing (accidental presses never fire). Vertical pages (Digital Crown) lead to quick actions,
// the Mother card, the medical card and settings.
import SwiftUI

struct HomeView: View {
  @Environment(AppModel.self) private var model
  @Environment(\.isLuminanceReduced) private var dimmed
  @State private var askAlerts = false

  var body: some View {
    VStack(spacing: 6) {
      HStack(spacing: 6) {
        Circle().fill(model.readinessColor).frame(width: 8, height: 8).accessibilityHidden(true)
        Text(model.statusLine).font(.system(size: 12, weight: .medium)).foregroundStyle(.secondary).lineLimit(2).minimumScaleFactor(0.8)
      }
      .accessibilityElement(children: .combine)
      SOSRing(title: model.t("wHoldSos"), silent: false) { SosController.shared.start(source: "hold") }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .opacity(dimmed ? 0.6 : 1)
      if askAlerts {
        Button { Task { await Notifications.requestPermission(); SosController.shared.requestLocationPermission(); askAlerts = await Notifications.needsPermission() } } label: {
          Label(model.t("wAllowAlerts"), systemImage: "bell.badge").font(.system(size: 12, weight: .semibold))
        }
        .buttonStyle(.bordered)
        .accessibilityHint(model.t("wAllowAlertsWhy"))
      }
      if model.context.demoMode {
        Text(model.t("demoBanner")).font(.system(size: 10)).foregroundStyle(Theme.warning).multilineTextAlignment(.center).lineLimit(2)
      }
    }
    .padding(.horizontal, 4)
    .task { askAlerts = await Notifications.needsPermission() || SosController.shared.locationNeedsPermission }
    .containerBackground(Theme.gradient("rose").opacity(0.55), for: .tabView)
  }
}

/// Hold-to-fire ring. Accessibility: VoiceOver reads the purpose; a VoiceOver double-tap-and-hold works too.
struct SOSRing: View {
  let title: String
  let silent: Bool
  var holdSeconds: Double = 3
  let action: () -> Void
  @State private var progress: CGFloat = 0
  @State private var pressing = false
  @State private var ticks = 0
  @State private var timer: Timer?
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    GeometryReader { geo in
      let size = min(geo.size.width, geo.size.height)
      ZStack {
        Circle().fill(silent ? AnyShapeStyle(Theme.surface2) : AnyShapeStyle(Theme.gradient("rose")))
        Circle().stroke(Color.white.opacity(0.15), lineWidth: 8)
        Circle().trim(from: 0, to: progress).stroke(Color.white, style: StrokeStyle(lineWidth: 8, lineCap: .round)).rotationEffect(.degrees(-90))
        VStack(spacing: 2) {
          Image(systemName: silent ? "bell.slash.fill" : "sos").font(.system(size: size * 0.22, weight: .bold))
          Text(pressing ? "\(max(1, Int(holdSeconds) - ticks))" : title).font(.system(size: pressing ? size * 0.16 : 12, weight: .semibold)).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.5).padding(.horizontal, size * 0.14)
        }
        .foregroundStyle(.white)
      }
      .frame(width: size, height: size)
      .scaleEffect(pressing && !reduceMotion ? 0.94 : 1)
      .animation(reduceMotion ? nil : .spring(response: 0.4, dampingFraction: 1), value: pressing)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(Circle())
      .onLongPressGesture(minimumDuration: holdSeconds, maximumDistance: 30, perform: {
        timer?.invalidate(); pressing = false; progress = 0; ticks = 0
        action()
      }, onPressingChanged: { p in
        pressing = p
        timer?.invalidate()
        if p {
          ticks = 0
          withAnimation(.linear(duration: holdSeconds)) { progress = 1 }
          Haptics.play(.holdTick)
          timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { t in ticks += 1; if ticks < Int(holdSeconds) { Haptics.play(.holdTick) } else { t.invalidate() } }
        } else {
          withAnimation(reduceMotion ? nil : .spring(response: 0.5, dampingFraction: 0.85)) { progress = 0 }
        }
      })
      .accessibilityLabel(title)
      .accessibilityHint("Touch and hold for three seconds")
      .accessibilityAddTraits(.isButton)
      .accessibilityAction(named: Text(title)) { action() }
    }
  }
}
