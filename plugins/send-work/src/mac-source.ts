// The Mac app behind the shortcut, compiled on the machine it runs on (`mac-app.ts`): the box over any app, and the
// microphone. It reads a command a line on stdin, writes an event a line on stdout, and quits when stdin closes. What
// work is and where it goes is the server's; the app only draws it.

export const MAC_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleExecutable</key><string>pi-send-work</string>
	<key>CFBundleIdentifier</key><string>com.pedroklein.pi-send-work</string>
	<key>CFBundleIconFile</key><string>icon</string>
	<key>CFBundleName</key><string>Pi Send Work</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>0.1.0</string>
	<key>CFBundleVersion</key><string>1</string>
	<key>LSMinimumSystemVersion</key><string>14.0</string>
	<key>LSUIElement</key><true/>
	<key>NSMicrophoneUsageDescription</key><string>To turn what you say into text on this Mac. The sound is not kept or sent.</string>
</dict>
</plist>
`;

export const MAC_SWIFT = String.raw`
import AppKit
import AVFoundation
import Carbon.HIToolbox
import Speech
import SwiftUI

// MARK: What the server says and hears

struct Place: Codable, Equatable {
	let key: String
	let kind: String
	let name: String
	let detail: String
	let means: String
	let why: String
	/// Shown before anything is searched for.
	let first: Bool
}

struct Config: Decodable {
	struct Shortcut: Decodable {
		let code: UInt32
		let modifiers: UInt32
	}
	let shortcut: Shortcut?
	let language: String
}

struct Found: Decodable {
	let text: String
	let sure: Bool
	let options: [Place]
	let problem: String
}

struct Sent: Decodable {
	let id: String
	let state: String
	let place: Place?
	let options: [Place]
	let fresh: Bool
	let problem: String
	/// When a temporary session goes, in words.
	let ends: String
}

struct Answer: Decodable {
	let id: String
	let text: String
	let problem: String
}

struct Undone: Decodable {
	let id: String
	let text: String
}

struct Command: Decodable {
	let config: Config?
	let found: Found?
	let places: [Place]?
	let sent: Sent?
	let answer: Answer?
	let undone: Undone?
	/// A page listens through this Mac's microphone, without the box.
	let talk: String?
	let hush: String?
}

struct Event: Encodable {
	let kind: String
	var id: String?
	var text: String?
	var to: String?
	var live: String?
	var level: Int?
	var error: String?
	var languages: [String]?
}

func tell(_ event: Event) {
	guard let line = try? JSONEncoder().encode(event) else { return }
	FileHandle.standardOutput.write(line + Data("\n".utf8))
}

// MARK: Dictation

struct Refusal: LocalizedError {
	let errorDescription: String?
	init(_ words: String) { errorDescription = words }
}

// Older Command Line Tools know no SpeechTranscriber: the box is then built without dictation.
#if compiler(>=6.2)
@available(macOS 26, *)
final class Listener {
	private let engine = AVAudioEngine()
	private let sound: AsyncStream<AVAudioPCMBuffer>
	private let hear: AsyncStream<AVAudioPCMBuffer>.Continuation
	private var work: Task<String, Error>?

	init() { (sound, hear) = AsyncStream.makeStream(of: AVAudioPCMBuffer.self) }

	/// Turns what feed gets into text until finish; heard is told the settled words and the ones that may still change.
	func transcribe(_ language: String, heard: @escaping @MainActor (String, String) -> Void) {
		let sound = self.sound
		work = Task {
			let wanted = language.isEmpty ? Locale.current : Locale(identifier: language)
			guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: wanted) else {
				throw Refusal("This Mac can't turn that language into text.")
			}
			let transcriber = SpeechTranscriber(locale: locale, preset: .progressiveTranscription)
			if let missing = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
				try await missing.downloadAndInstall()
			}
			guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
				throw Refusal("This Mac can't turn speech into text.")
			}
			let (input, give) = AsyncStream.makeStream(of: AnalyzerInput.self)
			let analyzer = SpeechAnalyzer(modules: [transcriber])
			let reading = Task {
				var settled = ""
				for try await result in transcriber.results {
					let words = String(result.text.characters)
					if result.isFinal { settled += words }
					await heard(settled, result.isFinal ? "" : words)
				}
				return settled
			}
			try await analyzer.start(inputSequence: input)
			var converter: AVAudioConverter?
			for await buffer in sound {
				if converter?.inputFormat != buffer.format { converter = AVAudioConverter(from: buffer.format, to: format) }
				if let converter, let next = Listener.convert(buffer, with: converter) { give.yield(AnalyzerInput(buffer: next)) }
			}
			give.finish()
			try await analyzer.finalizeAndFinishThroughEndOfInput()
			return try await reading.value
		}
	}

	func feed(_ buffer: AVAudioPCMBuffer) { hear.yield(buffer) }

	func openMicrophone(level: @escaping @MainActor (Float) -> Void) throws {
		let node = engine.inputNode
		let format = node.outputFormat(forBus: 0)
		guard format.sampleRate > 0 else { throw Refusal("There is no microphone.") }
		node.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
			self?.feed(buffer)
			let loud = Listener.loudness(buffer)
			Task { @MainActor in level(loud) }
		}
		engine.prepare()
		try engine.start()
	}

	/// Closes the microphone at once, and answers the words when the last ones are settled.
	func finish() async throws -> String {
		if engine.isRunning {
			engine.stop()
			engine.inputNode.removeTap(onBus: 0)
		}
		hear.finish()
		return try await work?.value ?? ""
	}

	private static func convert(_ buffer: AVAudioPCMBuffer, with converter: AVAudioConverter) -> AVAudioPCMBuffer? {
		let ratio = converter.outputFormat.sampleRate / converter.inputFormat.sampleRate
		let frames = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 16
		guard let next = AVAudioPCMBuffer(pcmFormat: converter.outputFormat, frameCapacity: frames) else { return nil }
		var isGiven = false
		var failure: NSError?
		converter.convert(to: next, error: &failure) { _, status in
			status.pointee = isGiven ? .noDataNow : .haveData
			defer { isGiven = true }
			return isGiven ? nil : buffer
		}
		return failure == nil ? next : nil
	}

	private static func loudness(_ buffer: AVAudioPCMBuffer) -> Float {
		guard let samples = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return 0 }
		var sum: Float = 0
		for index in 0..<Int(buffer.frameLength) { sum += samples[index] * samples[index] }
		let decibels = 10 * log10(max(sum / Float(buffer.frameLength), 1e-9))
		return min(1, max(0, (decibels + 55) / 45))
	}
}
#endif

// MARK: What the box holds

enum Stage { case write, choose, answer, sent }

/// The empty name is the box's own; a page's dictation has one of its own.
struct Hearing {
	let id: String
	let before: String
	var settled = ""
	var live = ""
	var isEnding = false
}

@MainActor
final class Work: ObservableObject {
	@Published var stage = Stage.write
	@Published var text = "" { didSet { if text != oldValue { textChanged() } } }
	@Published var found: Found?
	@Published var picked: Place?
	@Published var places: [Place] = []
	@Published var query = "" { didSet { if query != oldValue { row = 0 } } }
	@Published var row = 0
	@Published var card = 0
	@Published var sent: Sent?
	@Published var answer: Answer?
	@Published var asked = ""
	@Published var more = ""
	@Published var hearing: Hearing?
	@Published var levels: [Float] = Array(repeating: 0, count: 20)
	@Published var problem = ""

	var language = ""
	var hide: () -> Void = {}
	/// Gives the keyboard back to the app below, the box still in sight.
	var stepBack: () -> Void = {}
	/// A field that gets the keyboard selects its words, and the next key would replace them.
	var caretToEnd: () -> Void = {}
	var isKeeping = false
	/// The shortcut is held down to talk.
	var isHeld = false

	private var finding: Task<Void, Never>?
	private var leaving: Task<Void, Never>?
	private var listener: Any?
	private var limit: Task<Void, Never>?

	var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
	private var foundHere: Found? { found?.text == trimmed ? found : nil }
	var target: Place? { picked ?? (foundHere?.sure == true ? foundHere?.options.first : nil) }
	var unsure: Found? { target == nil ? foundHere : nil }
	var isListening: Bool { hearing?.id == "" }

	var shown: [Place] {
		let offered = isKeeping ? places.filter { $0.kind == "place" } : places
		let words = query.lowercased().split(separator: " ")
		if !words.isEmpty {
			return Array(offered.filter { place in
				let name = (place.name + " " + place.detail + " " + place.means).lowercased()
				return words.allSatisfy { name.contains($0) }
			}.prefix(8))
		}
		let top = target.flatMap { target in offered.first { $0.key == target.key } }
		return Array(((top.map { [$0] } ?? []) + offered.filter { $0.first && $0.key != top?.key }).prefix(8))
	}

	private func textChanged() {
		finding?.cancel()
		problem = ""
		card = 0
		let wanted = trimmed
		guard picked == nil, wanted.count >= 12 else { return }
		finding = Task {
			try? await Task.sleep(for: .milliseconds(700))
			if !Task.isCancelled { tell(Event(kind: "typed", text: wanted)) }
		}
	}

	func send(to place: Place? = nil) {
		guard !trimmed.isEmpty, hearing == nil else { return }
		finding?.cancel()
		let to = place ?? target ?? unsure.flatMap { $0.options.indices.contains(card) ? $0.options[card] : nil }
		let id = UUID().uuidString.lowercased()
		sent = Sent(id: id, state: "finding", place: to, options: [], fresh: false, problem: "", ends: "")
		tell(Event(kind: "send", id: id, text: trimmed, to: to?.key))
		asked = trimmed
		if to?.kind == "temporary" {
			answer = nil
			stage = .answer
		} else {
			stage = .sent
			stepBack()
		}
		text = ""
		picked = nil
		found = nil
	}

	func update(_ next: Sent) {
		guard next.id == sent?.id else { return }
		sent = next
		if stage == .sent && next.state == "sent" { leaveSoon() }
	}

	private func leaveSoon() {
		leaving?.cancel()
		leaving = Task {
			try? await Task.sleep(for: .seconds(8))
			if !Task.isCancelled && stage == .sent { hide() }
		}
	}

	/// Whatever the box was last used for, it opens to write; an answer stays until it is closed.
	func open() {
		leaving?.cancel()
		if stage != .answer { stage = .write }
		problem = ""
		tell(Event(kind: "opened"))
	}

	func choose(keeping: Bool = false) {
		isKeeping = keeping
		query = ""
		row = 0
		stage = .choose
	}

	func take(_ place: Place) {
		if isKeeping, let sent {
			tell(Event(kind: "move", id: sent.id, to: place.key))
			isKeeping = false
			stage = .sent
			stepBack()
			leaveSoon()
			return
		}
		stage = .write
		if unsure != nil { send(to: place) } else { picked = place }
	}

	func makeTemporary() {
		if let place = places.first(where: { $0.kind == "temporary" }) { take(place) }
	}

	func answerWhich(_ place: Place) {
		guard let sent else { return }
		tell(Event(kind: "move", id: sent.id, to: place.key))
	}

	func undo() {
		guard let sent else { return }
		tell(Event(kind: "undo", id: sent.id))
	}

	func openInPi() {
		guard let sent else { return }
		tell(Event(kind: "open", id: sent.id))
		stage = .write
		hide()
	}

	func askMore() {
		let words = more.trimmingCharacters(in: .whitespacesAndNewlines)
		guard let sent, !words.isEmpty else { return }
		tell(Event(kind: "more", id: sent.id, text: words))
		asked = words
		answer = nil
		more = ""
	}

	/// Esc: one step back, and at last out of the way. The words stay.
	func back() {
		if hearing?.id == "" { stopListening(); return }
		if stage == .choose {
			stage = isKeeping ? .answer : .write
			isKeeping = false
			return
		}
		if stage == .answer { stage = .write }
		hide()
	}

	// MARK: Talking

	func startListening(_ id: String) {
		guard hearing == nil else {
			if !id.isEmpty { tell(Event(kind: "ended", id: id, text: "", error: "The microphone is in use.")) }
			return
		}
		if id.isEmpty && stage != .answer { stage = .write }
		let before = stage == .answer ? more : text
		hearing = Hearing(id: id, before: before.isEmpty || before.hasSuffix(" ") ? before : before + " ")
		#if compiler(>=6.2)
		guard #available(macOS 26, *) else {
			ended("", "Dictation needs macOS 26 or later.")
			return
		}
		let listener = Listener()
		self.listener = listener
		Task {
			guard await AVCaptureDevice.requestAccess(for: .audio) else {
				ended("", "Pi Send Work may not use the microphone. Allow it in System Settings, Privacy & Security, Microphone.")
				return
			}
			guard hearing?.id == id, hearing?.isEnding == false else { return ended("", "") }
			listener.transcribe(language) { [weak self] settled, live in self?.heard(id, settled, live) }
			do {
				try listener.openMicrophone { [weak self] level in self?.sounded(id, level) }
			} catch {
				_ = try? await listener.finish()
				ended("", error.localizedDescription)
				return
			}
			// Nobody dictates this long: a microphone left open by mistake closes.
			limit = Task {
				try? await Task.sleep(for: .seconds(600))
				if !Task.isCancelled { stopListening() }
			}
		}
		#else
		ended("", "Dictation needs macOS 26 and its Command Line Tools.")
		#endif
	}

	func stopListening() {
		guard let hearing, !hearing.isEnding else { return }
		self.hearing?.isEnding = true
		limit?.cancel()
		#if compiler(>=6.2)
		guard #available(macOS 26, *), let listener = listener as? Listener else { return }
		Task {
			do { ended(try await listener.finish(), "") } catch { ended("", error.localizedDescription) }
		}
		#endif
	}

	private func heard(_ id: String, _ settled: String, _ live: String) {
		guard hearing?.id == id else { return }
		hearing?.settled = settled
		hearing?.live = live
		if !id.isEmpty { tell(Event(kind: "heard", id: id, text: settled, live: live)) }
	}

	private func sounded(_ id: String, _ level: Float) {
		guard hearing?.id == id else { return }
		levels = levels.dropFirst() + [level]
		if !id.isEmpty { tell(Event(kind: "heard", id: id, level: Int(level * 100))) }
	}

	private func ended(_ words: String, _ error: String) {
		guard let was = hearing else { return }
		hearing = nil
		listener = nil
		levels = Array(repeating: 0, count: 20)
		let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
		if !was.id.isEmpty {
			tell(Event(kind: "ended", id: was.id, text: words, error: error.isEmpty ? nil : error))
			return
		}
		problem = error
		guard !words.isEmpty else { return }
		if stage == .answer { more = was.before + words } else { text = was.before + words }
	}
}

// MARK: How it looks

func shade(_ light: UInt32, _ dark: UInt32) -> Color {
	Color(nsColor: NSColor(name: nil) { look in
		let hex = look.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light
		return NSColor(
			srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1
		)
	})
}

enum Look {
	static let surface = shade(0xFFFFFF, 0x1E2224)
	static let foot = shade(0xF4F4F2, 0x272C2E)
	static let line = shade(0xDCDCDA, 0x3A4144)
	static let words = shade(0x1A1A1A, 0xEDEDEB)
	static let quiet = shade(0x5C5C5A, 0xA6ADB0)
	static let accent = shade(0x2A6480, 0x7DB8D4)
	static let onAccent = shade(0xFFFFFF, 0x10181C)
	static let picked = shade(0xE8F0F5, 0x2B3A42)
	static let code = shade(0xEBEBEB, 0x2A2F32)
}

struct Mic: View {
	@ObservedObject var work: Work
	var size: CGFloat = 44

	var body: some View {
		Button { work.isListening ? work.stopListening() : work.startListening("") } label: {
			Image(systemName: "mic")
				.font(.system(size: size * 0.38, weight: .medium))
				.foregroundStyle(work.isListening ? Look.onAccent : Look.words)
				.frame(width: size, height: size)
				.background(Circle().fill(work.isListening ? Look.accent : .clear))
				.overlay(Circle().stroke(work.isListening ? .clear : Look.line))
				.contentShape(Circle())
		}
		.buttonStyle(.plain)
		.accessibilityLabel(work.isListening ? "Stop talking" : "Talk")
	}
}

struct Wave: View {
	let levels: [Float]

	var body: some View {
		HStack(spacing: 3) {
			ForEach(levels.indices, id: \.self) { index in
				Capsule().fill(Look.accent).frame(width: 3, height: 5 + CGFloat(levels[index]) * 25)
			}
		}
		.frame(height: 30)
		.accessibilityHidden(true)
	}
}

struct Key: View {
	let name: String
	let does: String

	var body: some View {
		HStack(spacing: 6) {
			Text(name).padding(.horizontal, 7).padding(.vertical, 2)
				.overlay(RoundedRectangle(cornerRadius: 4).stroke(Look.line))
			Text(does)
		}
		.font(.system(size: 13)).foregroundStyle(Look.quiet)
	}
}

struct Main: ButtonStyle {
	func makeBody(configuration: Configuration) -> some View {
		configuration.label.font(.system(size: 16)).foregroundStyle(Look.onAccent)
			.padding(.horizontal, 20).frame(height: 44)
			.background(RoundedRectangle(cornerRadius: 4).fill(Look.accent.opacity(configuration.isPressed ? 0.8 : 1)))
	}
}

struct Link: ButtonStyle {
	func makeBody(configuration: Configuration) -> some View {
		configuration.label.font(.system(size: 15)).foregroundStyle(Look.accent)
			.padding(.horizontal, 8).frame(height: 40).contentShape(Rectangle())
			.opacity(configuration.isPressed ? 0.6 : 1)
	}
}

func symbol(_ kind: String) -> String {
	switch kind {
	case "session": return "bubble.left"
	case "temporary": return "hourglass"
	default: return "folder"
	}
}

struct Chip: View {
	let place: Place
	let choose: () -> Void

	var body: some View {
		Button(action: choose) {
			HStack(spacing: 8) {
				Image(systemName: place.kind == "temporary" ? "hourglass" : "arrow.right").foregroundStyle(Look.accent)
				Text(place.name).fontWeight(.semibold)
				if place.kind == "place" && !place.detail.isEmpty {
					Text("in").foregroundStyle(Look.quiet)
					Text(place.detail)
				}
				Image(systemName: "chevron.down").font(.system(size: 11)).foregroundStyle(Look.quiet)
			}
			.lineLimit(1).font(.system(size: 16)).foregroundStyle(Look.words)
			.padding(.horizontal, 14).frame(height: 44)
			.background(RoundedRectangle(cornerRadius: 6).fill(Look.surface))
			.overlay(RoundedRectangle(cornerRadius: 6).stroke(Look.line))
		}
		.buttonStyle(.plain)
	}
}

struct Cards: View {
	let options: [Place]
	let picked: Int
	let take: (Place) -> Void

	var body: some View {
		HStack(alignment: .top, spacing: 12) {
			ForEach(Array(options.prefix(3).enumerated()), id: \.element.key) { index, place in
				Button { take(place) } label: {
					VStack(alignment: .leading, spacing: 4) {
						HStack {
							Text(place.name).fontWeight(.semibold)
							Spacer()
							if picked >= 0 { Text("⌘" + String(index + 1)).font(.system(size: 13)).foregroundStyle(Look.quiet) }
						}
						if !place.detail.isEmpty { Text(place.detail) }
						Text(place.why).foregroundStyle(Look.quiet).fixedSize(horizontal: false, vertical: true)
					}
					.font(.system(size: 15)).foregroundStyle(Look.words).multilineTextAlignment(.leading)
					.padding(14).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
					.overlay(RoundedRectangle(cornerRadius: 6).stroke(index == picked ? Look.accent : Look.line, lineWidth: index == picked ? 2 : 1))
					.contentShape(Rectangle())
				}
				.buttonStyle(.plain)
			}
		}
		.fixedSize(horizontal: false, vertical: true)
	}
}

/// An answer's words, with its code in blocks that can be copied.
struct Said: View {
	let text: String

	private struct Piece {
		let code: Bool
		let text: String
	}

	private var pieces: [Piece] {
		let fence = String(repeating: "\u{60}", count: 3)
		return text.components(separatedBy: fence).enumerated().compactMap { index, part in
			let code = index % 2 == 1
			let body = code && part.contains("\n") ? part.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false).dropFirst().joined() : part
			let trimmed = body.trimmingCharacters(in: .whitespacesAndNewlines)
			return trimmed.isEmpty ? nil : Piece(code: code, text: trimmed)
		}
	}

	private func styled(_ text: String) -> AttributedString {
		let options = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)
		return (try? AttributedString(markdown: text, options: options)) ?? AttributedString(text)
	}

	var body: some View {
		VStack(alignment: .leading, spacing: 14) {
			ForEach(Array(pieces.enumerated()), id: \.offset) { _, piece in
				if piece.code {
					HStack(alignment: .top) {
						Text(piece.text).font(.system(size: 14, design: .monospaced)).textSelection(.enabled)
						Spacer()
						Button("Copy") {
							NSPasteboard.general.clearContents()
							NSPasteboard.general.setString(piece.text, forType: .string)
						}
						.buttonStyle(.plain).foregroundStyle(Look.accent).font(.system(size: 14))
					}
					.padding(14).background(RoundedRectangle(cornerRadius: 6).fill(Look.code))
				} else {
					Text(styled(piece.text)).font(.system(size: 16)).lineSpacing(3).textSelection(.enabled)
				}
			}
		}
		.frame(maxWidth: .infinity, alignment: .leading)
	}
}

struct Box: View {
	@ObservedObject var work: Work
	@FocusState private var focus: Stage?

	var body: some View {
		VStack(spacing: 14) {
			VStack(alignment: .leading, spacing: 0) {
				switch work.stage {
				case .write: writing
				case .choose: choosing
				case .answer: answering
				case .sent: gone
				}
			}
			.foregroundStyle(Look.words)
			.background(Look.surface)
			.clipShape(RoundedRectangle(cornerRadius: 14))
			.overlay(RoundedRectangle(cornerRadius: 14).stroke(Look.line))
			.shadow(color: .black.opacity(0.28), radius: 22, y: 12)
			if work.stage == .write && !work.isListening && work.unsure == nil { hints }
			Spacer(minLength: 0)
		}
		.padding(.horizontal, 40).padding(.top, 56)
		.frame(width: 800, height: 760)
		.onChange(of: work.stage) { takeKeys() }
		.onChange(of: work.isListening) { takeKeys() }
		.onChange(of: focus) { DispatchQueue.main.async { work.caretToEnd() } }
		.onAppear { takeKeys() }
		.onReceive(NotificationCenter.default.publisher(for: NSWindow.didBecomeKeyNotification)) { _ in takeKeys() }
	}

	private func takeKeys() {
		focus = work.stage
		DispatchQueue.main.async { work.caretToEnd() }
	}

	private var hints: some View {
		HStack(spacing: 18) {
			Key(name: "Tab", does: "another place")
			Key(name: "⌘T", does: "temporary")
			Key(name: "Esc", does: "close, words are kept")
		}
		.padding(.horizontal, 14).padding(.vertical, 8)
		.background(RoundedRectangle(cornerRadius: 8).fill(Look.surface))
	}

	private func foot<Content: View>(inset: CGFloat = 23, @ViewBuilder _ content: () -> Content) -> some View {
		HStack(spacing: 12, content: content)
			.padding(.horizontal, inset).frame(maxWidth: .infinity, minHeight: 66)
			.background(Look.foot)
			.overlay(alignment: .top) { Rectangle().fill(Look.line).frame(height: 1) }
	}

	private var spoken: Text {
		let hearing = work.hearing
		return Text((hearing?.before ?? "") + (hearing?.settled ?? "")) + Text(hearing?.live ?? "").foregroundColor(Look.quiet)
	}

	/// The last words stay in sight, however long somebody talks.
	private func hearing(upTo height: CGFloat) -> some View {
		ViewThatFits(in: .vertical) {
			spoken
			ScrollView { spoken.frame(maxWidth: .infinity, alignment: .leading) }.defaultScrollAnchor(.bottom)
		}
		.frame(maxHeight: height).fixedSize(horizontal: false, vertical: true)
	}

	private var head: some View {
		HStack(alignment: .top, spacing: 16) {
			Group {
				if work.isListening { hearing(upTo: 200) } else {
					TextField("What should get done?", text: $work.text, axis: .vertical)
						.textFieldStyle(.plain).lineLimit(1...8).focused($focus, equals: .write)
				}
			}
			.font(.system(size: 21)).lineSpacing(4)
			.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
			Mic(work: work)
		}
		.padding(.horizontal, 23).padding(.vertical, 18)
	}

	@ViewBuilder private var writing: some View {
		head
		if !work.problem.isEmpty { trouble(work.problem) }
		if let unsure = work.unsure, !work.isListening {
			VStack(alignment: .leading, spacing: 12) {
				Text(unsure.options.isEmpty ? "Pi doesn't know where this belongs. Choose a place." : "Which one do you mean?")
					.font(.system(size: 15))
				if !unsure.problem.isEmpty { Text(unsure.problem).font(.system(size: 14)).foregroundStyle(Look.quiet) }
				Cards(options: unsure.options, picked: work.card) { work.send(to: $0) }
			}
			.padding(.horizontal, 23).padding(.bottom, 20)
			foot(inset: 15) {
				Button("Another place") { work.choose() }.buttonStyle(Link())
				Button("Make it temporary") { work.makeTemporary() }.buttonStyle(Link())
				Spacer()
				Text("Nothing is sent yet").font(.system(size: 15)).foregroundStyle(Look.quiet).padding(.trailing, 8)
			}
		} else if work.isListening {
			foot {
				Wave(levels: work.levels)
				Text(work.hearing?.isEnding == true ? "One moment…" : work.isHeld ? "Let go to stop" : "Press Enter to stop").font(.system(size: 15)).foregroundStyle(Look.quiet)
				Spacer()
				if let place = work.target { Chip(place: place) { work.choose() } }
			}
		} else {
			foot {
				if let place = work.target {
					Chip(place: place) { work.choose() }
					Text(place.why).font(.system(size: 15)).foregroundStyle(Look.quiet).lineLimit(2)
				} else {
					Image(systemName: "arrow.right").foregroundStyle(Look.accent)
					Text("Pi finds the place while you write").font(.system(size: 15)).foregroundStyle(Look.quiet)
				}
				Spacer()
				if !work.trimmed.isEmpty { Button("Send") { work.send() }.buttonStyle(Main()) }
			}
		}
	}

	private func trouble(_ words: String) -> some View {
		Text(words).font(.system(size: 14)).foregroundStyle(shade(0xA3271C, 0xF0988E))
			.fixedSize(horizontal: false, vertical: true)
			.padding(.horizontal, 23).padding(.bottom, 16)
	}

	@ViewBuilder private var choosing: some View {
		Text(work.isKeeping ? "Keep it where?" : work.trimmed.isEmpty ? "Where should it go?" : work.trimmed)
			.font(.system(size: 21)).lineSpacing(4).lineLimit(3)
			.padding(.horizontal, 23).padding(.vertical, 22)
		Rectangle().fill(Look.line).frame(height: 1).padding(.horizontal, 23)
		VStack(spacing: 0) {
			ForEach(Array(work.shown.enumerated()), id: \.element.key) { index, place in
				Button { work.take(place) } label: {
					HStack(spacing: 12) {
						Image(systemName: symbol(place.kind)).frame(width: 18).foregroundStyle(index == work.row ? Look.accent : Look.quiet)
						Text(place.name).fontWeight(index == work.row ? .semibold : .regular)
						Spacer(minLength: 20)
						Text(place.means).font(.system(size: 14)).foregroundStyle(Look.quiet)
					}
					.lineLimit(1).font(.system(size: 16))
					.padding(.leading, place.kind == "session" ? 36 : 14).padding(.trailing, 14).frame(height: 52)
					.background(RoundedRectangle(cornerRadius: 6).fill(index == work.row ? Look.picked : .clear))
					.contentShape(Rectangle())
				}
				.buttonStyle(.plain)
			}
			if work.shown.isEmpty { Text("Nothing found").foregroundStyle(Look.quiet).frame(height: 52) }
		}
		.padding(.horizontal, 9).padding(.vertical, 10)
		foot {
			Key(name: "↑ ↓", does: "choose")
			Key(name: "Enter", does: "take it")
			Spacer()
			TextField("Type to search", text: $work.query).textFieldStyle(.plain).multilineTextAlignment(.trailing)
				.font(.system(size: 15)).frame(width: 260).focused($focus, equals: .choose)
		}
	}

	@ViewBuilder private var answering: some View {
		Text(work.asked).font(.system(size: 21)).lineSpacing(4).lineLimit(3)
			.padding(.horizontal, 23).padding(.top, 22).padding(.bottom, 18)
		Rectangle().fill(Look.line).frame(height: 1).padding(.horizontal, 23)
		VStack(alignment: .leading, spacing: 18) {
			if let answer = work.answer {
				if !answer.problem.isEmpty { Text(answer.problem).font(.system(size: 15)).foregroundStyle(Look.quiet) }
				ViewThatFits(in: .vertical) {
					Said(text: answer.text)
					ScrollView { Said(text: answer.text) }
				}
				.frame(maxHeight: 380).fixedSize(horizontal: false, vertical: true)
			} else if work.sent?.state == "failed" {
				Text(work.sent?.problem ?? "").font(.system(size: 15))
			} else {
				HStack(spacing: 10) {
					ProgressView().controlSize(.small)
					Text("Working").font(.system(size: 15)).foregroundStyle(Look.quiet)
				}
			}
			HStack {
				if work.isListening { hearing(upTo: 72).frame(maxWidth: .infinity, alignment: .leading) } else {
					TextField("Ask more…", text: $work.more).textFieldStyle(.plain).focused($focus, equals: .answer)
				}
				Mic(work: work, size: 30)
			}
			.font(.system(size: 15)).padding(.leading, 14).padding(.trailing, 8).frame(minHeight: 44)
			.overlay(RoundedRectangle(cornerRadius: 6).stroke(Look.line))
			if !work.problem.isEmpty { Text(work.problem).font(.system(size: 14)) }
		}
		.padding(.horizontal, 23).padding(.vertical, 18)
		foot {
			Image(systemName: "hourglass").foregroundStyle(Look.quiet)
			Text(work.sent?.ends ?? "").font(.system(size: 15)).foregroundStyle(Look.quiet)
			Spacer()
			if work.sent?.state == "sent" {
				Button("Open in Pi") { work.openInPi() }.buttonStyle(Link())
				Button { work.choose(keeping: true) } label: {
					Text("Keep it").padding(.horizontal, 6).overlay(RoundedRectangle(cornerRadius: 4).stroke(Look.accent).padding(.vertical, -10).padding(.horizontal, -6))
				}
				.buttonStyle(Link())
			}
		}
	}

	@ViewBuilder private var gone: some View {
		if let sent = work.sent {
			if sent.state == "asks" {
				VStack(alignment: .leading, spacing: 12) {
					Text(sent.options.isEmpty ? "Pi doesn't know where this belongs." : "Which one do you mean?").font(.system(size: 15))
					if !sent.problem.isEmpty { Text(sent.problem).font(.system(size: 14)).foregroundStyle(Look.quiet) }
					Cards(options: sent.options, picked: -1) { work.answerWhich($0) }
				}
				.padding(23)
			}
			HStack(spacing: 12) {
				if sent.state == "finding" { ProgressView().controlSize(.small) } else {
					Image(systemName: sent.state == "sent" ? "checkmark" : "exclamationmark.circle").foregroundStyle(Look.accent)
				}
				line(sent).font(.system(size: 16)).fixedSize(horizontal: false, vertical: true)
				Spacer()
				if sent.state == "sent" { Button("Open") { work.openInPi() }.buttonStyle(Link()) }
				if sent.fresh || sent.state != "sent" { Button("Undo") { work.undo() }.buttonStyle(Link()) }
			}
			.padding(.horizontal, 20).frame(minHeight: 64)
		}
	}

	private func line(_ sent: Sent) -> Text {
		switch sent.state {
		case "finding": return Text("Finding the place…")
		case "asks": return Text("Nothing is sent yet")
		case "failed": return Text(sent.problem)
		default:
			guard let place = sent.place else { return Text("Sent") }
			let name = Text(place.kind == "place" && !place.detail.isEmpty ? place.name + " / " + place.detail : place.name).fontWeight(.semibold)
			let start = Text("Pi works on it in ")
			return place.kind == "place" ? start + name + Text(", new session") : start + name
		}
	}
}

// MARK: The window and the shortcut

final class Panel: NSPanel {
	var takesKeys = true
	override var canBecomeKey: Bool { takesKeys }
}

let HOLD_SECONDS = 0.3

@MainActor
final class App: NSObject, NSApplicationDelegate, NSWindowDelegate {
	private let work = Work()
	private var panel: Panel!
	private var hotKey: EventHotKeyRef?
	private var holding: Task<Void, Never>?
	private var isSteppingBack = false

	func applicationDidFinishLaunching(_ notification: Notification) {
		NSApp.mainMenu = editMenu()
		panel = Panel(
			contentRect: NSRect(x: 0, y: 0, width: 800, height: 760),
			styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false
		)
		panel.level = .floating
		panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
		panel.isOpaque = false
		panel.backgroundColor = .clear
		panel.hasShadow = false
		panel.hidesOnDeactivate = false
		panel.contentView = NSHostingView(rootView: Box(work: work))
		panel.delegate = self
		work.hide = { [weak self] in self?.panel.orderOut(nil) }
		work.stepBack = { [weak self] in self?.stepBack() }
		work.caretToEnd = { [weak self] in (self?.panel.firstResponder as? NSTextView)?.moveToEndOfDocument(nil) }
		NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
			self?.pressed(event) == true ? nil : event
		}
		listenForShortcut()
		Thread.detachNewThread {
			while let line = readLine() {
				guard let command = try? JSONDecoder().decode(Command.self, from: Data(line.utf8)) else {
					tell(Event(kind: "failed", error: "unreadable command"))
					continue
				}
				DispatchQueue.main.async { MainActor.assumeIsolated { self.run(command) } }
			}
			DispatchQueue.main.async { NSApp.terminate(nil) }
		}
		Task {
			var languages: [String] = []
			#if compiler(>=6.2)
			if #available(macOS 26, *) { languages = await SpeechTranscriber.supportedLocales.map { $0.identifier(.bcp47) } }
			#endif
			tell(Event(kind: "ready", languages: languages.sorted()))
		}
	}

	private func run(_ command: Command) {
		if let config = command.config {
			work.language = config.language
			setShortcut(config.shortcut)
		}
		if let found = command.found { work.found = found }
		if let places = command.places { work.places = places }
		if let sent = command.sent { work.update(sent) }
		if let answer = command.answer, answer.id == work.sent?.id { work.answer = answer }
		if let undone = command.undone, undone.id == work.sent?.id {
			work.sent = nil
			work.text = undone.text
			work.stage = .write
			show()
		}
		if let id = command.talk { work.startListening(id) }
		if let id = command.hush, work.hearing?.id == id { work.stopListening() }
	}

	private func show() {
		work.open()
		panel.takesKeys = true
		let mouse = NSEvent.mouseLocation
		if let area = (NSScreen.screens.first { $0.frame.contains(mouse) } ?? NSScreen.main)?.visibleFrame {
			panel.setFrameTopLeftPoint(NSPoint(x: area.midX - 400, y: area.maxY - area.height * 0.16 + 36))
		}
		panel.makeKeyAndOrderFront(nil)
	}

	private func stepBack() {
		isSteppingBack = true
		panel.takesKeys = false
		panel.orderOut(nil)
		panel.orderFrontRegardless()
		isSteppingBack = false
	}

	func windowDidResignKey(_ notification: Notification) {
		if !isSteppingBack && panel.takesKeys && !work.isListening { panel.orderOut(nil) }
	}

	private func pressed(_ event: NSEvent) -> Bool {
		guard event.window === panel else { return false }
		let command = event.modifierFlags.contains(.command)
		let isComposing = (panel.firstResponder as? NSTextView)?.hasMarkedText() == true
		if isComposing { return false }
		switch Int(event.keyCode) {
		case kVK_Escape: work.back()
		case kVK_Tab where work.stage == .write: work.choose()
		case kVK_ANSI_T where command && work.stage == .write: work.makeTemporary()
		case kVK_Return, kVK_ANSI_KeypadEnter:
			if event.modifierFlags.contains(.shift) || event.modifierFlags.contains(.option) { return false }
			enter()
		case kVK_UpArrow where work.stage == .choose: work.row = max(0, work.row - 1)
		case kVK_DownArrow where work.stage == .choose: work.row = min(max(0, work.shown.count - 1), work.row + 1)
		default:
			guard command, work.stage == .write, let unsure = work.unsure, let digit = Int(event.charactersIgnoringModifiers ?? ""),
				unsure.options.prefix(3).indices.contains(digit - 1) else { return false }
			work.send(to: unsure.options[digit - 1])
		}
		return true
	}

	private func enter() {
		switch work.stage {
		case .write: work.isListening ? work.stopListening() : work.send()
		case .choose: if work.shown.indices.contains(work.row) { work.take(work.shown[work.row]) }
		case .answer: work.askMore()
		case .sent: break
		}
	}

	/// Without a menu, an app has no ⌘C, ⌘V, ⌘A and ⌘Z.
	private func editMenu() -> NSMenu {
		let edit = NSMenu(title: "Edit")
		edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
		edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
		edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
		edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
		edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
		edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
		let item = NSMenuItem()
		item.submenu = edit
		let menu = NSMenu()
		menu.addItem(NSMenuItem())
		menu.addItem(item)
		return menu
	}

	private func setShortcut(_ shortcut: Config.Shortcut?) {
		if let hotKey { UnregisterEventHotKey(hotKey) }
		hotKey = nil
		guard let shortcut else { return tell(Event(kind: "shortcut")) }
		let id = EventHotKeyID(signature: OSType(0x50695357), id: 1)
		let status = RegisterEventHotKey(shortcut.code, shortcut.modifiers, id, GetApplicationEventTarget(), 0, &hotKey)
		tell(Event(kind: "shortcut", error: status == noErr ? nil : "Another app uses this shortcut."))
	}

	private func listenForShortcut() {
		var kinds = [
			EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed)),
			EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyReleased)),
		]
		InstallEventHandler(GetApplicationEventTarget(), { _, event, _ in
			let isDown = GetEventKind(event) == UInt32(kEventHotKeyPressed)
			MainActor.assumeIsolated { app.shortcut(isDown) }
			return noErr
		}, kinds.count, &kinds, nil, nil)
	}

	/// Press to write, press again to close; hold to talk.
	func shortcut(_ isDown: Bool) {
		if !isDown {
			holding?.cancel()
			holding = nil
			if work.isHeld && work.isListening { work.stopListening() }
			work.isHeld = false
			return
		}
		let wasOpen = panel.isVisible && panel.isKeyWindow
		if !wasOpen { show() }
		holding = Task {
			try? await Task.sleep(for: .seconds(HOLD_SECONDS))
			if Task.isCancelled { return }
			work.isHeld = true
			work.startListening("")
		}
		if wasOpen {
			let held = holding
			Task {
				try? await Task.sleep(for: .seconds(HOLD_SECONDS))
				if held?.isCancelled == true { panel.orderOut(nil) }
			}
		}
	}
}

/// Runs this app again in its own name. Started by another app, macOS would ask for that one to use the microphone,
/// and refuse, as only this one says what it is for.
func standAlone() {
	guard getenv("PI_SEND_WORK_ALONE") == nil, let path = Bundle.main.executablePath else { return }
	typealias Disclaim = @convention(c) (UnsafeMutablePointer<posix_spawnattr_t?>, Int32) -> Int32
	guard let symbol = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "responsibility_spawnattrs_setdisclaim") else { return }
	var attributes: posix_spawnattr_t?
	posix_spawnattr_init(&attributes)
	posix_spawnattr_setflags(&attributes, Int16(POSIX_SPAWN_SETEXEC))
	_ = unsafeBitCast(symbol, to: Disclaim.self)(&attributes, 1)
	setenv("PI_SEND_WORK_ALONE", "1", 1)
	posix_spawn(nil, path, nil, &attributes, CommandLine.unsafeArgv, environ)
}

standAlone()
let app = MainActor.assumeIsolated { App() }
MainActor.assumeIsolated {
	NSApplication.shared.delegate = app
	NSApplication.shared.setActivationPolicy(.accessory)
	NSApplication.shared.run()
}
`;
