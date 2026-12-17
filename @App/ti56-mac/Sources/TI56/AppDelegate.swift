import AppKit
import WebKit

/// WKWebView ohne Kontextmenü.
final class QuietWebView: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        menu.removeAllItems()
    }
}

/// Zustand des Rechners (Speicher, Programm, Winkelmodus) als JSON-Datei.
/// Ort: Application Support/TI56/state.json im Container der App; `TI56_DATA_DIR` ersetzt den Ordner.
final class StateFile {
    let url: URL

    init() {
        let dir: URL
        if let env = ProcessInfo.processInfo.environment["TI56_DATA_DIR"], !env.isEmpty {
            dir = URL(fileURLWithPath: env, isDirectory: true)
        } else {
            let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            dir = support.appendingPathComponent("TI56", isDirectory: true)
        }
        url = dir.appendingPathComponent("state.json")
    }

    private static func isObject(_ data: Data) -> Bool {
        guard let obj = try? JSONSerialization.jsonObject(with: data) else { return false }
        return obj is [String: Any]
    }

    func read() -> String? {
        guard let data = try? Data(contentsOf: url), StateFile.isObject(data) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func write(_ text: String) {
        guard let data = text.data(using: .utf8), StateFile.isObject(data) else { return }
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(),
                                                 withIntermediateDirectories: true)
        try? data.write(to: url, options: .atomic)
    }
}

/// Nimmt `{op: "save", value: "<json>"}` von der Seite entgegen.
final class SaveHandler: NSObject, WKScriptMessageHandler {
    let file: StateFile

    init(file: StateFile) {
        self.file = file
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let op = body["op"] as? String, op == "save",
              let value = body["value"] as? String else { return }
        file.write(value)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    static let pageSize = NSSize(width: 380, height: 730)
    static let minSize = NSSize(width: 266, height: 511)
    static let background = NSColor(srgbRed: 0x14 / 255, green: 0x14 / 255, blue: 0x16 / 255, alpha: 1)

    var window: NSWindow!
    var webView: QuietWebView!
    var pageURL: URL!
    let state = StateFile()
    var firstLoadDone = false
    var pageLoaded = false
    var terminating = false

    // MARK: Start

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let url = locatePage() else {
            fail("Die Seite des Rechners (ti56.html) fehlt im Programm.")
            return
        }
        pageURL = url
        buildMenu()
        buildWindow()
        NSApp.activate(ignoringOtherApps: true)
    }

    func locatePage() -> URL? {
        if let env = ProcessInfo.processInfo.environment["TI56_HTML"], !env.isEmpty {
            return URL(fileURLWithPath: env)
        }
        return Bundle.main.url(forResource: "ti56", withExtension: "html")
    }

    func fail(_ text: String) {
        let alert = NSAlert()
        alert.messageText = "Der Rechner konnte nicht geladen werden"
        alert.informativeText = text
        alert.runModal()
        NSApp.terminate(nil)
    }

    // MARK: Fenster

    func startSize() -> NSSize {
        var size = Self.pageSize
        if let screen = NSScreen.main {
            let room = screen.visibleFrame.height - 80
            if room < size.height {
                let scale = max(room / size.height, Self.minSize.height / size.height)
                size = NSSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
            }
        }
        return size
    }

    func buildWindow() {
        let config = WKWebViewConfiguration()
        let content = config.userContentController
        content.add(SaveHandler(file: state), name: "ti56")
        let saved = state.read() ?? "null"
        content.addUserScript(WKUserScript(source: "window.TI56_SAVED = \(saved);",
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let size = startSize()
        webView = QuietWebView(frame: NSRect(origin: .zero, size: size), configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsMagnification = false
        webView.allowsBackForwardNavigationGestures = false
        webView.setValue(false, forKey: "drawsBackground")
        webView.underPageBackgroundColor = Self.background
        if #available(macOS 13.3, *) { webView.isInspectable = false }
        webView.autoresizingMask = [.width, .height]

        window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "TI-56"
        window.isReleasedWhenClosed = false
        window.backgroundColor = Self.background
        window.contentView = webView
        window.contentAspectRatio = Self.pageSize
        window.contentMinSize = Self.minSize
        if !window.setFrameUsingName("TI56MainWindow") { window.center() }
        window.setFrameAutosaveName("TI56MainWindow")
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)

        webView.loadFileURL(pageURL, allowingReadAccessTo: pageURL.deletingLastPathComponent())
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if terminating || webView == nil { return .terminateNow }
        // Die Seite sichert verzögert; vor dem Beenden noch einmal sichern lassen.
        terminating = true
        webView.evaluateJavaScript("window.TI56 && TI56.flush(); true") { _, _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
                NSApp.reply(toApplicationShouldTerminate: true)
            }
        }
        return .terminateLater
    }

    // MARK: Abschottung: nur die eigene Seite, keine weiteren Fenster

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let target = navigationAction.request.url?.standardizedFileURL.path
        if !firstLoadDone, target == pageURL.standardizedFileURL.path {
            firstLoadDone = true
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageLoaded = true
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        if !pageLoaded { fail(error.localizedDescription) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        firstLoadDone = false
        webView.loadFileURL(pageURL, allowingReadAccessTo: pageURL.deletingLastPathComponent())
    }

    // MARK: Menü

    func buildMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        main.addItem(appItem)
        let appMenu = NSMenu(title: "TI-56")
        appItem.submenu = appMenu
        appMenu.addItem(withTitle: "Über TI-56", action: #selector(showAbout(_:)), keyEquivalent: "").target = self
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "TI-56 ausblenden", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Andere ausblenden",
                                         action: #selector(NSApplication.hideOtherApplications(_:)),
                                         keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Alle einblenden", action: #selector(NSApplication.unhideAllApplications(_:)),
                        keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "TI-56 beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let editItem = NSMenuItem()
        main.addItem(editItem)
        let editMenu = NSMenu(title: "Bearbeiten")
        editItem.submenu = editMenu
        editMenu.addItem(withTitle: "Anzeige kopieren", action: #selector(copyDisplay(_:)), keyEquivalent: "c").target = self
        editMenu.addItem(withTitle: "Zahl einfügen", action: #selector(pasteNumber(_:)), keyEquivalent: "v").target = self

        let progItem = NSMenuItem()
        main.addItem(progItem)
        let progMenu = NSMenu(title: "Programm")
        progItem.submenu = progMenu
        progMenu.addItem(withTitle: "Programmliste", action: #selector(toggleList(_:)), keyEquivalent: "l").target = self
        progMenu.addItem(withTitle: "Bedienung", action: #selector(toggleHelp(_:)), keyEquivalent: "?").target = self
        progMenu.addItem(.separator())
        progMenu.addItem(withTitle: "Programm löschen …", action: #selector(clearProgram(_:)), keyEquivalent: "")
            .target = self
        progMenu.addItem(withTitle: "Speicher löschen …", action: #selector(clearMemory(_:)), keyEquivalent: "")
            .target = self

        let winItem = NSMenuItem()
        main.addItem(winItem)
        let winMenu = NSMenu(title: "Fenster")
        winItem.submenu = winMenu
        winMenu.addItem(withTitle: "Minimieren", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "Zoomen", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        winMenu.addItem(.separator())
        winMenu.addItem(withTitle: "Schließen", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = winMenu

        NSApp.mainMenu = main
    }

    @objc func showAbout(_ sender: Any?) {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["CFBundleShortVersionString"] as? String ?? "?"
        let build = info["CFBundleVersion"] as? String ?? "?"
        let credits = NSAttributedString(
            string: "Programmierbarer Rechner nach dem Vorbild des Texas Instruments SR-56 (1976): "
                + "algebraische Eingabe (AOS), 10 Speicher, 100 Programmschritte.\n"
                + "Eigenständige Nachbildung, nicht mit Texas Instruments verbunden.",
            attributes: [.font: NSFont.systemFont(ofSize: 11)])
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "TI-56",
            .applicationVersion: version,
            .version: build,
            .credits: credits,
        ])
    }

    /// ⌘C: Wert der Anzeige in die Zwischenablage.
    @objc func copyDisplay(_ sender: Any?) {
        webView.evaluateJavaScript("TI56.copyText()") { value, _ in
            guard let text = value as? String, !text.isEmpty else {
                NSSound.beep()
                return
            }
            let pb = NSPasteboard.general
            pb.clearContents()
            pb.setString(text, forType: .string)
        }
    }

    /// ⌘V: Zahl aus der Zwischenablage nach x.
    @objc func pasteNumber(_ sender: Any?) {
        guard let text = NSPasteboard.general.string(forType: .string) else {
            NSSound.beep()
            return
        }
        webView.callAsyncJavaScript("return TI56.paste(text);", arguments: ["text": text], in: nil,
                                    in: .page) { result in
            if case .success(let value) = result, (value as? Bool) == true { return }
            NSSound.beep()
        }
    }

    @objc func toggleList(_ sender: Any?) {
        webView.evaluateJavaScript("TI56.toggleList(); true", completionHandler: nil)
    }

    @objc func toggleHelp(_ sender: Any?) {
        webView.evaluateJavaScript("TI56.toggleHelp(); true", completionHandler: nil)
    }

    @objc func clearProgram(_ sender: Any?) {
        confirm("Programm löschen?", "Alle 100 Programmschritte werden geleert.", button: "Löschen") {
            self.webView.evaluateJavaScript("TI56.clearProgram(); true", completionHandler: nil)
        }
    }

    @objc func clearMemory(_ sender: Any?) {
        confirm("Speicher löschen?", "Die Speicher 0–9 und die Statistik werden auf 0 gesetzt.", button: "Löschen") {
            self.webView.evaluateJavaScript("TI56.clearMemory(); true", completionHandler: nil)
        }
    }

    func confirm(_ title: String, _ text: String, button: String, action: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = text
        alert.addButton(withTitle: button)
        alert.addButton(withTitle: "Abbrechen")
        alert.beginSheetModal(for: window) { response in
            if response == .alertFirstButtonReturn { action() }
        }
    }
}
