// Home: the big hold-to-SOS ring. Hold 3 s; the ring fills with a haptic tick every second. A short tap
// does nothing (accidental presses never fire). Vertical pages (Digital Crown) lead to quick actions,
// the Mother card, the medical card and settings.
import SwiftUI

struct HomeView: View {
  @Environment(AppModel.self) private var model
  @Environment(\.isLuminanceReduced) private var dimmed
  @State private var askAlerts = false

  // Glanceable, OLED-dark (watch reference): readiness ring + status top, the hold-to-SOS disc in the middle,
  // two plain facts at the bottom. Nothing personal is shown (no names, no places).
  var body: some View {
    VStack(spacing: 4) {
      HStack(alignment: .top) {
        ReadinessRing(value: model.context.readiness).frame(width: 30, height: 30)
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          Text(model.sos?.phase == "active" ? model.t("sosActive") : model.t("protected"))
            .font(.system(size: 15, weight: .semibold, design: .rounded))
            .foregroundStyle(model.sos?.phase == "active" ? Theme.accent : .white)
          Text(model.phoneReachable ? model.t("phoneConnected") : model.t("phoneUnreachable"))
            .font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
        }
      }
      .accessibilityElement(children: .combine)
      if let j = model.context.journey { JourneyStrip(journey: j) }
      SOSRing(title: model.t("wHoldSos"), silent: false) { SosController.shared.start(source: "hold") }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .opacity(dimmed ? 0.55 : 1)
      if askAlerts {
        Button { Task { await Notifications.requestPermission(); SosController.shared.requestLocationPermission(); askAlerts = await Notifications.needsPermission() } } label: {
          Label(model.t("wAllowAlerts"), systemImage: "bell.badge").font(.system(size: 12, weight: .semibold))
        }
        .buttonStyle(.bordered)
        .accessibilityHint(model.t("wAllowAlertsWhy"))
      } else if model.context.demoMode {
        Text(model.t("demoBanner")).font(.system(size: 10, weight: .medium)).foregroundStyle(Theme.warning).multilineTextAlignment(.center).lineLimit(1).minimumScaleFactor(0.7)
      }
    }
    .padding(.horizontal, 6)
    .task { askAlerts = await Notifications.needsPermission() || SosController.shared.locationNeedsPermission }
    .containerBackground(Color.black, for: .tabView)
  }
}

/// One line for a journey running on the phone: status, time left, arrival time (and the place only if allowed).
struct JourneyStrip: View {
  let journey: WatchJourney
  var body: some View {
    let asking = journey.status == "asking"
    HStack(spacing: 4) {
      Image(systemName: asking ? "exclamationmark.triangle.fill" : journey.protected ? "shield.lefthalf.filled" : "location.fill")
        .foregroundStyle(asking ? Theme.warning : Color.green)
      Text(asking ? "Are you safe? Check phone" : "\(journey.leftMin) min · ETA \(journey.eta)\(journey.dest.map { " · \($0)" } ?? "")")
        .font(.system(size: 12, weight: .semibold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7)
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel(asking ? "Journey check: are you safe? Answer on your phone" : "Journey, \(journey.leftMin) minutes left, arriving \(journey.eta)\(journey.protected ? ", protected" : "")")
  }
}

/// Activity-style readiness ring: warm gradient arc on a dim track (how ready the phone setup is, 0…1).
struct ReadinessRing: View {
  let value: Double
  var body: some View {
    ZStack {
      Circle().stroke(Theme.accent.opacity(0.22), lineWidth: 5)
      Circle().trim(from: 0, to: max(0.02, min(1, value)))
        .stroke(AngularGradient(colors: [Color(hex: 0xe5254f), Color(hex: 0xff7a45), Color(hex: 0xffb020)], center: .center), style: StrokeStyle(lineWidth: 5, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
    .accessibilityLabel("Readiness \(Int(value * 100)) percent")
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
        Circle().fill(silent ? AnyShapeStyle(Theme.surface2) : AnyShapeStyle(RadialGradient(colors: [Color(hex: 0x3d0612), Color.black], center: .center, startRadius: 0, endRadius: size * 0.55)))
        Circle().inset(by: 5).stroke(Theme.accent.opacity(0.28), lineWidth: 10)
        Circle().inset(by: 5).trim(from: 0, to: progress)
          .stroke(AngularGradient(colors: [Color(hex: 0xe5254f), Color(hex: 0xff7a45), Color(hex: 0xe5254f)], center: .center), style: StrokeStyle(lineWidth: 10, lineCap: .round))
          .rotationEffect(.degrees(-90))
        VStack(spacing: 3) {
          Text(pressing ? "\(max(1, Int(holdSeconds) - ticks))" : "SOS")
            .font(.system(size: size * (pressing ? 0.34 : 0.26), weight: .heavy, design: .rounded))
            .foregroundStyle(pressing ? Theme.accent : .white)
            .contentTransition(.numericText())
          Text(pressing ? " " : title).font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.6).padding(.horizontal, size * 0.18)
        }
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
