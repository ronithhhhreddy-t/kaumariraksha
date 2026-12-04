// Quick actions, fake call, medical card, Mother card, Walk Home session, discreet face and settings mirror.
import SwiftUI
import WatchKit

struct QuickActionsView: View {
  @Environment(AppModel.self) private var model
  private let cols = [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)]
  var body: some View {
    ScrollView {
      LazyVGrid(columns: cols, spacing: 8) {
        NavigationLink { SOSRing(title: model.t("wSilentHold"), silent: true) { SosController.shared.start(source: "watch-silent", silent: true) }.padding() } label: { Tile(icon: "bell.slash.fill", title: model.t("silentSos"), tint: .white) }
        Button { SosController.shared.start(source: "watch", kind: .medical) } label: { Tile(icon: "cross.case.fill", title: model.t("medicalSos"), tint: Theme.sky) }
        Button { model.showFakeCall = true; PhoneLink.shared.send("fakecall.start", [:], guaranteed: false) } label: { Tile(icon: "phone.arrow.down.left", title: model.t("fakeCall"), tint: Theme.success) }
        NavigationLink { SessionView() } label: { Tile(icon: "figure.walk", title: model.t("walkWithMe"), tint: Theme.warning) }
        Button { PhoneLink.shared.send("checkin.reply", ["answer": "ok", "manual": true]); Haptics.play(.cancelled) } label: { Tile(icon: "checkmark.shield.fill", title: model.t("imSafe"), tint: Theme.success) }
        Button { PhoneLink.shared.send("share.location", ["location": SosController.shared.lastFix.map { ["lat": $0.lat, "lng": $0.lng] } ?? [:]]) } label: { Tile(icon: "location.fill", title: model.t("shareLocation"), tint: Theme.sky) }
      }
      .buttonStyle(.plain)
    }
    .navigationTitle(model.t("quickActions"))
    .containerBackground(Color.black, for: .tabView)
  }
}

/// A square action tile: coloured glyph in a soft circle, label below (watch reference: glanceable, big targets).
struct Tile: View {
  let icon: String; let title: String; let tint: Color
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Image(systemName: icon).font(.system(size: 17, weight: .semibold)).foregroundStyle(tint)
        .frame(width: 34, height: 34).background(Circle().fill(tint.opacity(0.18)))
      Text(title).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
    }
    .frame(maxWidth: .infinity, minHeight: 78, alignment: .topLeading)
    .padding(10)
    .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white.opacity(0.1)))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

struct FakeCallView: View {
  @Environment(AppModel.self) private var model
  @State private var accepted: Date? = nil
  @State private var ring: Timer?
  var body: some View {
    VStack(spacing: 10) {
      Text(accepted == nil ? model.t("wIncomingCall") : "").font(.caption).foregroundStyle(.secondary)
      Text(model.context.contacts.first?.name ?? "Amma").font(.title3.bold())
      if let a = accepted { Text(a, style: .timer).font(.body.monospacedDigit()) }
      HStack(spacing: 16) {
        Button { ring?.invalidate(); model.showFakeCall = false } label: { Image(systemName: "phone.down.fill") }.buttonStyle(.borderedProminent).tint(.red)
          .accessibilityLabel(model.t("wDecline"))
        if accepted == nil {
          Button { ring?.invalidate(); accepted = Date() } label: { Image(systemName: "phone.fill") }.buttonStyle(.borderedProminent).tint(.green)
            .accessibilityLabel(model.t("wAccept"))
        }
      }
    }
    .onAppear { ring = Timer.scheduledTimer(withTimeInterval: 1.2, repeats: true) { _ in WKInterfaceDevice.current().play(.notification) } }
    .onDisappear { ring?.invalidate() }
  }
}

struct MedicalCardView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    let m = model.context.medical
    List {
      row(model.t("wBlood"), m.blood)
      row(model.t("wConditions"), m.conditions)
      row(model.t("wAllergies"), m.allergies)
      row(model.t("wMedicines"), m.medicines)
      if m.pregnant == true { row(model.t("tabMother"), m.weeks.map { model.t("wWeek", ["n": $0]) }) }
      Section(model.t("wContacts")) { ForEach(model.context.contacts) { c in Text("\(c.name)\(c.relation.map { " · \($0)" } ?? "")") } }
    }
    .navigationTitle(model.t("wMedicalCard"))
  }
  @ViewBuilder func row(_ k: String, _ v: String?) -> some View {
    VStack(alignment: .leading) { Text(k).font(.caption2).foregroundStyle(.secondary); Text(v?.isEmpty == false ? v! : "—") }
  }
}

/// W5: keep the watch useful every day — pregnancy week, next reminder, Call 108.
struct MotherCardView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let w = model.context.pregnancyWeek {
        Text(model.t("wWeek", ["n": w])).font(.title2.bold())
        Text(model.t("tabMother")).font(.caption).foregroundStyle(.secondary)
      }
      if let r = model.context.nextReminder { Label(r, systemImage: "syringe").font(.footnote) }
      if let url = SosController.shared.callURL("108") { Link(destination: url) { Label(model.t("call108"), systemImage: "cross.case.fill") }.buttonStyle(.borderedProminent).tint(Theme.info) }
      else { Label(model.t("call108") + " · demo", systemImage: "cross.case").font(.footnote).foregroundStyle(.secondary) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .containerBackground(LinearGradient(colors: [Color(hex: 0x0a4f3b), .black], startPoint: .top, endPoint: .bottom), for: .tabView)
  }
}

struct SessionView: View {
  @Environment(AppModel.self) private var model
  private var hs: HealthSession { HealthSession.shared }
  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        if hs.running {
          Text(model.t("wWalkHome")).font(.headline)
          if let s = hs.startedAt { Text(s, style: .timer).font(.title3.monospacedDigit()) }
          HStack {
            Label(hs.heartRate.map { "\(Int($0))" } ?? "—", systemImage: "heart.fill").foregroundStyle(Theme.accent)
            Spacer()
            Label("\(Int(WKInterfaceDevice.current().batteryLevel * 100))%", systemImage: "battery.75")
          }
          .font(.footnote)
          Button(model.t("wEndSession")) { Task { await hs.stop(save: false) } }.buttonStyle(.bordered)
          Button(model.t("save")) { Task { await hs.stop(save: true) } }.buttonStyle(.bordered)
        } else {
          Text(model.t("wWalkHome")).font(.headline)
          Text(model.t("wDrain", ["p": hs.expectedDrainPerHour])).font(.footnote).foregroundStyle(.secondary)
          Text(model.t("wSessionEnds", ["h": Int(model.context.settings.sessionLimitH)])).font(.footnote).foregroundStyle(.secondary)
          Button(model.t("start")) { Task { await hs.start() } }.buttonStyle(.borderedProminent).tint(Theme.accent)
        }
      }
    }
  }
}

/// Discreet face: looks like a plain clock + weather screen. Long-press the temperature for 3 s → silent SOS.
struct DiscreetFaceView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    TimelineView(.everyMinute) { ctx in
      VStack(spacing: 4) {
        Text(ctx.date, style: .time).font(.system(size: 38, weight: .semibold, design: .rounded))
        Text(ctx.date.formatted(.dateTime.weekday(.wide).day().month())).font(.footnote).foregroundStyle(.secondary)
        HStack(spacing: 4) {
          Image(systemName: "cloud.sun.fill").symbolRenderingMode(.multicolor)
          Text("29°").font(.title3)
        }
        .padding(8)
        .contentShape(Rectangle())
        .onLongPressGesture(minimumDuration: 3) { SosController.shared.start(source: "watch-silent", silent: true) }
        .accessibilityLabel("Weather")
      }
    }
  }
}

struct SettingsMirrorView: View {
  @Environment(AppModel.self) private var model
  var body: some View {
    let s = model.context.settings
    List {
      LabeledContent(model.t("wLanguage"), value: ["en": "English", "te": "తెలుగు", "hi": "हिन्दी"][model.lang] ?? model.lang)
      LabeledContent(model.t("wHapticOnly"), value: s.hapticOnly ? "✓" : "—")
      LabeledContent(model.t("wSiren"), value: s.siren ? "✓" : "—")
      LabeledContent(model.t("wReadiness"), value: "\(Int(model.context.readiness * 100))%")
      Section(model.t("wTriggers")) { ForEach(s.triggers.sorted(by: { $0.key < $1.key }), id: \.key) { k, v in LabeledContent(k, value: v ? "✓" : "—") } }
      Section(model.t("wLimits")) {
        Text("The watch can't send SMS by itself — it uses your iPhone, the server, or a call you tap.")
        Text("No background microphone or motion outside a Walk Home session.")
        Text("Apple's fall detection needs an Apple entitlement and runs Apple's own SOS first.")
        Text("The watch app's name and icon can't change with your disguise.")
        Text("Live heart rate needs an active session.")
      }
      .font(.footnote)
      Text(model.t("wSetOnPhone")).font(.footnote).foregroundStyle(.secondary)
    }
    .navigationTitle(model.t("settings"))
  }
}
