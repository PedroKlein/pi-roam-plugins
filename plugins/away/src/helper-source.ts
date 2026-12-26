// The Mac app that shows the alerts, compiled on the machine it runs on (`helper.ts`). It reads a command a line on
// stdin, writes an event a line on stdout, and quits when stdin closes. A process without a bundle of its own can't
// use UNUserNotificationCenter, and `osascript` notifications open Script Editor when clicked.

export const HELPER_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleExecutable</key><string>pi-alerts</string>
	<key>CFBundleIdentifier</key><string>com.pedroklein.pi-alerts</string>
	<key>CFBundleIconFile</key><string>icon</string>
	<key>CFBundleName</key><string>Pi Alerts</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>0.1.0</string>
	<key>CFBundleVersion</key><string>1</string>
	<key>LSMinimumSystemVersion</key><string>13.0</string>
	<key>LSUIElement</key><true/>
</dict>
</plist>
`;

export const HELPER_SWIFT = String.raw`
import AppKit
import UserNotifications

struct Alert: Decodable {
	let id: String
	let title: String
	let subtitle: String
	let body: String
	let sound: Bool
	let buttons: [String]
}

struct Command: Decodable {
	let show: Alert?
	let remove: [String]?
}

struct Event: Encodable {
	let kind: String
	var id: String?
	var button: Int?
	var error: String?
}

func send(_ event: Event) {
	guard let line = try? JSONEncoder().encode(event) else { return }
	FileHandle.standardOutput.write(line + Data("\n".utf8))
}

final class Helper: NSObject, NSApplicationDelegate, UNUserNotificationCenterDelegate {
	private let center = UNUserNotificationCenter.current()
	private var categories: [String: UNNotificationCategory] = [:]

	func applicationDidFinishLaunching(_ notification: Notification) {
		center.delegate = self
		center.requestAuthorization(options: [.alert, .sound]) { granted, error in
			send(Event(kind: granted ? "ready" : "denied", error: error?.localizedDescription))
		}
		Thread.detachNewThread {
			while let line = readLine() {
				guard let command = try? JSONDecoder().decode(Command.self, from: Data(line.utf8)) else {
					send(Event(kind: "failed", error: "unreadable command"))
					continue
				}
				DispatchQueue.main.async { self.run(command) }
			}
			DispatchQueue.main.async { NSApp.terminate(nil) }
		}
	}

	private func run(_ command: Command) {
		if let ids = command.remove {
			center.removeDeliveredNotifications(withIdentifiers: ids)
			center.removePendingNotificationRequests(withIdentifiers: ids)
		}
		if let alert = command.show { show(alert) }
	}

	private func show(_ alert: Alert) {
		let content = UNMutableNotificationContent()
		content.title = alert.title
		content.subtitle = alert.subtitle
		content.body = alert.body
		content.sound = alert.sound ? .default : nil
		if !alert.buttons.isEmpty {
			let category = alert.buttons.joined(separator: "\u{1f}")
			categories[category] = UNNotificationCategory(
				identifier: category,
				actions: alert.buttons.enumerated().map { UNNotificationAction(identifier: String($0.offset), title: $0.element) },
				intentIdentifiers: []
			)
			center.setNotificationCategories(Set(categories.values))
			content.categoryIdentifier = category
		}
		center.add(UNNotificationRequest(identifier: alert.id, content: content, trigger: nil)) { error in
			send(Event(kind: error == nil ? "shown" : "failed", id: alert.id, error: error?.localizedDescription))
		}
	}

	func userNotificationCenter(
		_ center: UNUserNotificationCenter,
		willPresent notification: UNNotification,
		withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void
	) {
		done([.banner, .list, .sound])
	}

	func userNotificationCenter(
		_ center: UNUserNotificationCenter,
		didReceive response: UNNotificationResponse,
		withCompletionHandler done: @escaping () -> Void
	) {
		let id = response.notification.request.identifier
		switch response.actionIdentifier {
		case UNNotificationDismissActionIdentifier: break
		case UNNotificationDefaultActionIdentifier: send(Event(kind: "opened", id: id))
		default: send(Event(kind: "pressed", id: id, button: Int(response.actionIdentifier)))
		}
		done()
	}
}

let helper = Helper()
NSApplication.shared.delegate = helper
NSApplication.shared.setActivationPolicy(.accessory)
NSApplication.shared.run()
`;
