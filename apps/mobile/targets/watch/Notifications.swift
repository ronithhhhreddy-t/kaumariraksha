// Actionable notifications: "Are you okay?" → "I'm OK" / "Need help". Works with the phone in a bag.
// No answer within the timeout → the phone escalates (the phone owns the timer).
import UserNotifications

enum Notifications {
  static let checkInCategory = "MOTHER_CHECKIN"

  static func register() {
    let c = UNUserNotificationCenter.current()
    let ok = UNNotificationAction(identifier: "ok", title: AppModel.shared.t("imOk"), options: [])
    let help = UNNotificationAction(identifier: "help", title: AppModel.shared.t("needHelp"), options: [.destructive])
    c.setNotificationCategories([UNNotificationCategory(identifier: checkInCategory, actions: [ok, help], intentIdentifiers: [], options: [])])
    c.delegate = NotificationDelegate.shared
    // No permission prompt at launch: a system alert makes the app inactive (and WatchConnectivity
    // unreachable) while the user may be opening the app to call for help. We ask in context instead
    // (the "Allow check-in alerts" button on HomeView), after saying why.
  }

  static func needsPermission() async -> Bool {
    await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .notDetermined
  }
  static func requestPermission() async {
    _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
  }

  static func scheduleCheckIn(id: String, question: String) {
    let content = UNMutableNotificationContent()
    content.title = "MOTHER"
    content.body = question
    content.categoryIdentifier = checkInCategory
    content.userInfo = ["checkinId": id]
    content.interruptionLevel = .timeSensitive
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
  }

  static func reminder(text: String, id: String) {
    let content = UNMutableNotificationContent()
    content.title = "MOTHER"
    content.body = text
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
  }
}

final class NotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
  static let shared = NotificationDelegate()
  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
    if let id = response.notification.request.content.userInfo["checkinId"] as? String, ["ok", "help"].contains(response.actionIdentifier) {
      CheckInResponder.reply(id: id, answer: response.actionIdentifier)
    }
    done()
  }
  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([.banner, .sound])
  }
}

enum CheckInResponder {
  static func reply(id: String, answer: String) {
    let model = AppModel.shared
    PhoneLink.shared.send("checkin.reply", ["answer": answer], id: id + ":reply")
    model.checkIn = nil
    if answer == "help" && !PhoneLink.shared.reachable { SosController.shared.start(source: "checkin", kind: model.pendingKind) }
  }
}
