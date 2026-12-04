// Active SOS, countdown, check-in and PIN pad.
import SwiftUI

struct ActiveSOSView: View {
  @Environment(AppModel.self) private var model
  @Environment(\.isLuminanceReduced) private var dimmed
  @State private var showPin = false

  var body: some View {
    if let sos = model.sos {
      if sos.displayCancelled {
        // What a coercer sees after the SOS PIN: a normal "cancelled" screen. The SOS continues.
        VStack(spacing: 10) {
          Image(systemName: "checkmark.circle.fill").font(.system(size: 40)).foregroundStyle(Theme.success)
          Text(model.t("sosCancelled")).font(.headline)
        }
      } else {
        ScrollView {
          VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
              Circle().fill(Theme.accent).frame(width: 8, height: 8)
              Text(sos.kind == "medical" ? model.t("medicalSos") : model.t("sosActive"))
                .font(.system(size: 14, weight: .semibold, design: .rounded)).foregroundStyle(Theme.accent)
              Spacer()
            }
            Text(Date(timeIntervalSince1970: sos.startedAt / 1000), style: .timer)
              .font(.system(size: 44, weight: .bold, design: .rounded).monospacedDigit())
              .foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
            Text(model.t("helpOnWay")).font(.system(size: 13)).foregroundStyle(.secondary)
            if !dimmed {
              VStack(alignment: .leading, spacing: 6) {
                ForEach(sos.steps.suffix(5)) { s in
                  HStack(alignment: .top, spacing: 8) {
                    Image(systemName: icon(s.state)).foregroundStyle(color(s.state)).font(.system(size: 12, weight: .bold)).frame(width: 14)
                    Text(s.text).font(.system(size: 13)).foregroundStyle(.white.opacity(0.9)).fixedSize(horizontal: false, vertical: true)
                  }
                }
                if sos.steps.isEmpty { ProgressView().frame(maxWidth: .infinity) }
              }
              .padding(10)
              .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.08)))
              let numbers = callTargets()
              ForEach(numbers, id: \.0) { n in
                if let url = SosController.shared.callURL(n.1) {
                  Link(destination: url) { Label("\(model.t("callNow")) · \(n.0)", systemImage: "phone.fill").frame(maxWidth: .infinity) }
                    .buttonStyle(.borderedProminent).tint(Theme.success)
                } else {
                  Label("\(n.0) · \(model.t("demoBanner"))", systemImage: "phone.badge.waveform").font(.system(size: 11)).foregroundStyle(.secondary)
                }
              }
              Button(role: .destructive) { showPin = true } label: { Label(model.t("cancelSos"), systemImage: "lock.fill").frame(maxWidth: .infinity) }
                .buttonStyle(.bordered)
            }
          }
        }
        .containerBackground(LinearGradient(colors: [Color(hex: 0x3d0612), .black], startPoint: .top, endPoint: .center), for: .navigation)
        .sheet(isPresented: $showPin) { PinPadView(title: model.t("wEnterPinCancel")) { _ in showPin = false } }
      }
    }
  }
  private func callTargets() -> [(String, String)] {
    var out: [(String, String)] = []
    if let c = model.context.contacts.first, model.context.settings.directCalling, let p = c.phone { out.append((c.name, p)) }
    out.append((model.sos?.kind == "medical" ? "108" : "112", model.sos?.kind == "medical" ? "108" : "112"))
    return out
  }
  private func icon(_ s: String) -> String { ["done": "checkmark", "simulated": "theatermasks.fill", "queued": "clock", "running": "arrow.triangle.2.circlepath", "failed": "exclamationmark", "manual": "hand.tap.fill"][s] ?? "circle.dotted" }
  private func color(_ s: String) -> Color { ["done": Theme.success, "simulated": Theme.info, "running": Theme.sky, "queued": Theme.warning, "manual": Theme.warning, "failed": Theme.accent][s] ?? Theme.muted }
}

struct CountdownView: View {
  @Environment(AppModel.self) private var model
  @State private var showPin = false
  var body: some View {
    TimelineView(.periodic(from: .now, by: 0.2)) { ctx in
      let left = max(0, (model.countdownEndsAt ?? ctx.date).timeIntervalSince(ctx.date))
      VStack(spacing: 6) {
        Text(model.t("countdownTitle")).font(.headline)
        ZStack {
          Circle().stroke(Color.white.opacity(0.15), lineWidth: 8)
          Circle().trim(from: 0, to: left / 10).stroke(Theme.accent, style: StrokeStyle(lineWidth: 8, lineCap: .round)).rotationEffect(.degrees(-90))
          Text("\(Int(ceil(left)))").font(.system(size: 40, weight: .bold, design: .rounded))
        }
        .frame(width: 88, height: 88)
        .accessibilityLabel("\(Int(ceil(left))) seconds")
        HStack {
          Button(model.t("cancel")) { showPin = true }.buttonStyle(.bordered)
          Button(model.t("callNow")) { model.countdownEndsAt = nil; SosController.shared.start(source: "fall", kind: model.pendingKind) }
            .buttonStyle(.borderedProminent).tint(Theme.accent)
            .handGestureShortcut(.primaryAction) // Double Tap confirms the SOS on supported models
        }
      }
    }
    .sheet(isPresented: $showPin) { PinPadView(title: model.t("countdownSub")) { _ in showPin = false } }
  }
}

struct CheckInView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    if let c = model.checkIn {
      TimelineView(.periodic(from: .now, by: 1)) { ctx in
        let left = max(0, c.endsAt.timeIntervalSince(ctx.date))
        VStack(spacing: 8) {
          Text(c.question).font(.headline).multilineTextAlignment(.center)
          Text("\(Int(left)) s").font(.caption).foregroundStyle(.secondary)
          Button(model.t("imOk")) { CheckInResponder.reply(id: c.id, answer: "ok") }.buttonStyle(.borderedProminent).tint(Theme.success)
          Button(model.t("needHelp")) { CheckInResponder.reply(id: c.id, answer: "help") }.buttonStyle(.bordered).tint(Theme.accent)
        }
        .onChange(of: left <= 0) { _, expired in
          // No answer: if the phone is gone, the watch escalates by itself (the phone's timer does it otherwise).
          if expired, model.checkIn?.id == c.id {
            model.checkIn = nil
            if !PhoneLink.shared.reachable {
              if model.pendingKind == .medical { SosController.shared.start(source: "checkin-missed", kind: .medical) }
              else { SosController.shared.autoTrigger(source: "checkin-missed", kind: .safety) }
            }
          }
        }
      }
    }
  }
}

/// PIN pad with the same rules as the phone: normal PIN cancels, SOS PIN fakes the cancel, throttling.
struct PinPadView: View {
  @Environment(AppModel.self) private var model
  let title: String
  let done: (Bool) -> Void
  @State private var pin = ""
  @State private var message: String? = nil

  var body: some View {
    ScrollView {
      VStack(spacing: 6) {
        Text(message ?? title).font(.footnote).foregroundStyle(message == nil ? Color.secondary : Theme.accent).multilineTextAlignment(.center)
        HStack(spacing: 6) { ForEach(0..<max(4, pin.count), id: \.self) { i in Circle().fill(i < pin.count ? Color.white : Color.white.opacity(0.2)).frame(width: 8, height: 8) } }
          .accessibilityLabel("\(pin.count) digits entered")
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 3), spacing: 4) {
          ForEach(["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"], id: \.self) { k in
            Button { press(k) } label: { Text(k).font(.system(size: 18, weight: .semibold)).frame(maxWidth: .infinity, minHeight: 32) }
              .buttonStyle(.bordered)
              .tint(k == "OK" ? Theme.accent : nil)
              .accessibilityLabel(k == "⌫" ? "Delete" : k)
          }
        }
      }
    }
  }

  private func press(_ k: String) {
    message = nil
    if k == "⌫" { _ = pin.popLast(); return }
    if k != "OK" { if pin.count < 6 { pin.append(k) }; return }
    guard pin.count >= 4 else { return }
    switch SosController.shared.cancel(pin: pin) {
    case .cancelled, .fakeCancelled: done(true)
    case .noPin: message = model.t("wCancelOnPhone")
    case .wrong: message = model.t("wrongPin"); Haptics.play(.error)
    case .locked(let s): message = model.t("tooManyTries", ["s": Int(s)]); Haptics.play(.error)
    }
    pin = ""
  }
}
