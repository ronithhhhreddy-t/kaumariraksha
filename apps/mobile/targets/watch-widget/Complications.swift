// Complications. Privacy: the wrist face shows only a status colour and "SOS" unless the user turns on
// details (then the next reminder is shown). Tapping opens the watch app straight on the SOS ring.
import WidgetKit
import SwiftUI

struct StatusEntry: TimelineEntry { let date: Date; let readiness: Double; let sosActive: Bool; let next: String? }

struct StatusProvider: TimelineProvider {
  func read() -> StatusEntry {
    let d = UserDefaults(suiteName: "group.in.mother001.app")
    return StatusEntry(date: Date(), readiness: d?.double(forKey: "readiness") ?? 0, sosActive: d?.bool(forKey: "sosActive") ?? false, next: d?.string(forKey: "nextReminder"))
  }
  func placeholder(in context: Context) -> StatusEntry { StatusEntry(date: Date(), readiness: 0.8, sosActive: false, next: nil) }
  func getSnapshot(in context: Context, completion: @escaping (StatusEntry) -> Void) { completion(read()) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<StatusEntry>) -> Void) {
    completion(Timeline(entries: [read()], policy: .after(Date().addingTimeInterval(15 * 60))))
  }
}

private let rose = Color(red: 1, green: 0.24, blue: 0.40)
private func colour(_ e: StatusEntry) -> Color { e.sosActive ? rose : e.readiness >= 0.8 ? .green : e.readiness >= 0.5 ? .orange : rose }

struct SOSCircular: View {
  let entry: StatusEntry
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      Image(systemName: "sos").font(.system(size: 20, weight: .bold)).widgetAccentable()
    }
    .widgetURL(URL(string: "motherwatch://sos"))
    .accessibilityLabel("MOTHER SOS")
  }
}
struct StatusRectangular: View {
  let entry: StatusEntry
  var body: some View {
    HStack(spacing: 6) {
      Circle().fill(colour(entry)).frame(width: 10, height: 10)
      VStack(alignment: .leading, spacing: 1) {
        Text(entry.sosActive ? "SOS active" : "MOTHER").font(.headline).widgetAccentable()
        Text("Readiness \(Int(entry.readiness * 100))%").font(.caption2)
        if let n = entry.next { Text(n).font(.caption2).lineLimit(1) }
      }
    }
    .widgetURL(URL(string: "motherwatch://sos"))
  }
}
struct NextInline: View {
  let entry: StatusEntry
  var body: some View { Text(entry.next ?? "MOTHER ready").widgetURL(URL(string: "motherwatch://sos")) }
}

struct MotherSOSWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "MotherSOS", provider: StatusProvider()) { e in SOSCircular(entry: e).containerBackground(.fill.tertiary, for: .widget) }
      .configurationDisplayName("SOS").description("Opens the hold-to-SOS ring.").supportedFamilies([.accessoryCircular, .accessoryCorner])
  }
}
struct MotherStatusWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "MotherStatus", provider: StatusProvider()) { e in StatusRectangular(entry: e).containerBackground(.fill.tertiary, for: .widget) }
      .configurationDisplayName("Readiness").description("Status colour and readiness.").supportedFamilies([.accessoryRectangular])
  }
}
struct MotherInlineWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "MotherInline", provider: StatusProvider()) { e in NextInline(entry: e).containerBackground(.fill.tertiary, for: .widget) }
      .configurationDisplayName("Next reminder").supportedFamilies([.accessoryInline])
  }
}

@main
struct MotherComplicationsBundle: WidgetBundle {
  var body: some Widget { MotherSOSWidget(); MotherStatusWidget(); MotherInlineWidget() }
}
