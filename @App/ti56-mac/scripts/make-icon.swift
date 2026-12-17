// Zeichnet das Symbol von TI-56 und schreibt ein .iconset.
// Aufruf: swift make-icon.swift <ausgabe.iconset>
import AppKit

func color(_ hex: UInt32, _ alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255, alpha: alpha)
}

func draw(size: Int) -> Data {
    let s = CGFloat(size)
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                               bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let u = s / 1024

    // Körper: abgerundetes Quadrat (Apple-Raster: 100 pt Rand bei 1024)
    let body = NSRect(x: 100 * u, y: 100 * u, width: 824 * u, height: 824 * u)
    let bodyPath = NSBezierPath(roundedRect: body, xRadius: 185 * u, yRadius: 185 * u)
    NSGraphicsContext.current?.cgContext.setShadow(offset: CGSize(width: 0, height: -12 * u), blur: 24 * u,
                                                   color: NSColor.black.withAlphaComponent(0.45).cgColor)
    NSGradient(starting: color(0x2e2e33), ending: color(0x19191c))!.draw(in: bodyPath, angle: -90)
    NSGraphicsContext.current?.cgContext.setShadow(offset: .zero, blur: 0, color: nil)
    color(0x5a5a60).setStroke()
    bodyPath.lineWidth = 5 * u
    bodyPath.stroke()

    // Kopf mit roter LED-Anzeige
    let head = NSRect(x: 170 * u, y: 560 * u, width: 684 * u, height: 280 * u)
    let headPath = NSBezierPath(roundedRect: head, xRadius: 40 * u, yRadius: 40 * u)
    NSGradient(starting: color(0x4c4c52), ending: color(0x2c2c30))!.draw(in: headPath, angle: -90)
    let lcd = head.insetBy(dx: 34 * u, dy: 40 * u)
    let lcdPath = NSBezierPath(roundedRect: lcd, xRadius: 22 * u, yRadius: 22 * u)
    NSGradient(starting: color(0x2a0808), ending: color(0x0c0202))!.draw(in: lcdPath, angle: -90)
    let glow = NSShadow()
    glow.shadowColor = color(0xff3a2e, 0.9)
    glow.shadowBlurRadius = 18 * u
    let text = NSAttributedString(string: "56", attributes: [
        .font: NSFont.monospacedSystemFont(ofSize: 170 * u, weight: .heavy),
        .foregroundColor: color(0xff3a2e),
        .shadow: glow,
    ])
    let ts = text.size()
    text.draw(at: NSPoint(x: lcd.maxX - ts.width - 40 * u, y: lcd.midY - ts.height / 2))

    // Tasten: 4 Spalten, 3 Zeilen; links oben die goldene 2nd-Taste, rechts die braunen Rechentasten
    let kw = 132 * u, kh = 92 * u, gap = 52 * u
    let x0 = 170 * u
    var y = 425 * u
    for row in 0..<3 {
        for col in 0..<4 {
            let r = NSRect(x: x0 + CGFloat(col) * (kw + gap), y: y, width: kw, height: kh)
            let p = NSBezierPath(roundedRect: r, xRadius: 18 * u, yRadius: 18 * u)
            let c: UInt32
            if row == 0 && col == 0 { c = 0xd6a640 } else if col == 3 { c = 0x84633d } else if row > 0 { c = 0xe6e1d6 } else { c = 0x3d3d43 }
            color(c).setFill()
            p.fill()
            color(0xffffff, 0.16).setStroke()
            p.lineWidth = 3 * u
            p.stroke()
        }
        y -= kh + gap
    }

    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "TI56.iconset"
try FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
let sizes: [(Int, String)] = [(16, "16x16"), (32, "16x16@2x"), (32, "32x32"), (64, "32x32@2x"), (128, "128x128"),
                              (256, "128x128@2x"), (256, "256x256"), (512, "256x256@2x"), (512, "512x512"),
                              (1024, "512x512@2x")]
for (px, name) in sizes {
    try draw(size: px).write(to: URL(fileURLWithPath: "\(out)/icon_\(name).png"))
}
print("iconset: \(sizes.count) Bilder in \(out)")
