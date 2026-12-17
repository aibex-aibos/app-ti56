import AppKit

// Einstieg: ein Fenster, kein Dokument.
let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
