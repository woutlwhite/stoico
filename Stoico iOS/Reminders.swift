import Foundation
import UserNotifications

/// All notifications are local (scheduled on the phone, no server needed).
/// iOS keeps at most 64 pending local notifications, so we schedule the next 60 days of
/// daily texts plus one expiry reminder, and refresh the list every time the app opens.
enum Reminders {
    private static let center = UNUserNotificationCenter.current()
    private static let dailyPrefix = "daily-"
    private static let expiryId = "expiry-reminder"
    private static let daysAhead = 60
    private static let expiryReminderHour = 18   // the evening before the app expires

    // MARK: Permission

    static func requestAuthorization() async -> Bool {
        (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    static func isAuthorized() async -> Bool {
        let s = await center.notificationSettings()
        return s.authorizationStatus == .authorized || s.authorizationStatus == .provisional
    }

    // MARK: Daily text

    /// Replaces all pending daily notifications with the next 60 days.
    static func rescheduleDaily(enabled: Bool, hour: Int, minute: Int) async {
        let pending = await center.pendingNotificationRequests()
        let old = pending.map { $0.identifier }.filter { $0.hasPrefix(dailyPrefix) }
        center.removePendingNotificationRequests(withIdentifiers: old)

        guard enabled, await isAuthorized() else { return }

        let cal = Calendar.current
        let today = cal.startOfDay(for: Date())
        let now = Date()

        for offset in 0..<daysAhead {
            guard let day = cal.date(byAdding: .day, value: offset, to: today) else { continue }
            var comps = cal.dateComponents([.year, .month, .day], from: day)
            comps.hour = hour
            comps.minute = minute
            guard let fire = cal.date(from: comps), fire > now else { continue }

            let item = TextStore.text(for: day)
            let content = UNMutableNotificationContent()
            content.title = "Stoico · \(item.author)"
            content.body = item.excerpt
            content.sound = .default

            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            let id = String(format: "%@%04d%02d%02d", dailyPrefix,
                            comps.year ?? 0, comps.month ?? 0, comps.day ?? 0)
            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
            try? await center.add(request)
        }
    }

    // MARK: Expiry of the installed build

    /// Expiry date of the provisioning profile embedded in the app.
    /// With a free Apple ID this is 7 days after installing from Xcode.
    /// Returns nil for App Store / TestFlight builds, which have no such file.
    static func expiryDate() -> Date? {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let start = data.range(of: Data("<?xml".utf8)),
              let end = data.range(of: Data("</plist>".utf8)),
              start.lowerBound < end.upperBound else { return nil }
        let plistData = data.subdata(in: start.lowerBound..<end.upperBound)
        guard let obj = try? PropertyListSerialization.propertyList(from: plistData, options: [], format: nil),
              let dict = obj as? [String: Any],
              let date = dict["ExpirationDate"] as? Date else { return nil }
        return date
    }

    /// Schedules one notification for 18:00 on the day before the build expires.
    /// Re-installing from Xcode gives a new expiry date, and the next launch moves the reminder.
    static func scheduleExpiryReminder() async {
        center.removePendingNotificationRequests(withIdentifiers: [expiryId])
        guard await isAuthorized(), let expiry = expiryDate() else { return }

        let cal = Calendar.current
        guard let dayBefore = cal.date(byAdding: .day, value: -1, to: expiry) else { return }
        var comps = cal.dateComponents([.year, .month, .day], from: dayBefore)
        comps.hour = expiryReminderHour
        comps.minute = 0
        guard let fire = cal.date(from: comps), fire > Date().addingTimeInterval(60) else { return }

        let content = UNMutableNotificationContent()
        content.title = "Stoico expires tomorrow"
        content.body = "Connect your iPhone to the Mac, open the project in Xcode and press Run to renew the app."
        content.sound = .default

        let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
        let request = UNNotificationRequest(identifier: expiryId, content: content, trigger: trigger)
        try? await center.add(request)
    }

    // MARK: Test

    /// Sends the day's real notification in 5 seconds, so you can check it works.
    static func sendTest() async {
        guard await isAuthorized() else { return }
        let item = TextStore.text(for: Date())
        let content = UNMutableNotificationContent()
        content.title = "Stoico · \(item.author)"
        content.body = item.excerpt
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 5, repeats: false)
        try? await center.add(UNNotificationRequest(identifier: "test-\(UUID().uuidString)",
                                                    content: content, trigger: trigger))
    }
}
