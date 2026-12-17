// swift-tools-version:5.9
import PackageDescription

// Hülle der macOS-App TI-56: ein Fenster mit WKWebView, die Seite liegt in Resources/.
let package = Package(
    name: "TI56",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(name: "TI56", path: "Sources/TI56"),
    ],
    swiftLanguageVersions: [.v5]
)
