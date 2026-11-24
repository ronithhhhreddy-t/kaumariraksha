// Renders the MOTHER:001 app icon, splash and decoy icons as PNGs with CoreGraphics (no design tools needed).
// Run: swift apps/mobile/scripts/make-icons.swift apps/mobile/assets
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."

func png(_ name: String, size: CGFloat, draw: (CGContext, CGFloat) -> Void) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size), pixelsHigh: Int(size), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let ctx = NSGraphicsContext.current!.cgContext
  draw(ctx, size)
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/\(name)"))
}

func hex(_ h: UInt32, _ a: CGFloat = 1) -> CGColor { CGColor(red: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a) }

func gradient(_ ctx: CGContext, _ s: CGFloat, _ colors: [UInt32]) {
  let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors.map { hex($0) } as CFArray, locations: nil)!
  ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: s), end: CGPoint(x: s, y: 0), options: [])
}

func shield(_ ctx: CGContext, _ s: CGFloat, scale: CGFloat = 1, color: CGColor = hex(0xffffff)) {
  let k = s / 512 * scale
  let ox = (s - 512 * k) / 2, oy = (s - 512 * k) / 2
  func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * k, y: s - (oy + y * k)) }
  let path = CGMutablePath()
  path.move(to: p(256, 104))
  path.addCurve(to: p(128, 150), control1: p(218, 136), control2: p(170, 150))
  path.addLine(to: p(128, 254))
  path.addCurve(to: p(256, 424), control1: p(128, 346), control2: p(184, 400))
  path.addCurve(to: p(384, 254), control1: p(328, 400), control2: p(384, 346))
  path.addLine(to: p(384, 150))
  path.addCurve(to: p(256, 104), control1: p(342, 150), control2: p(294, 136))
  path.closeSubpath()
  ctx.addPath(path)
  ctx.setStrokeColor(color)
  ctx.setLineWidth(28 * k)
  ctx.setLineJoin(.round)
  ctx.strokePath()
  let font = NSFont.systemFont(ofSize: 120 * k, weight: .heavy)
  let str = NSAttributedString(string: "M", attributes: [.font: font, .foregroundColor: NSColor(cgColor: color)!])
  let sz = str.size()
  str.draw(at: NSPoint(x: s / 2 - sz.width / 2, y: s - (oy + 300 * k) - font.descender * 0.2))
}

// App icon (no transparency, iOS masks the corners)
png("icon.png", size: 1024) { ctx, s in gradient(ctx, s, [0x2a0612, 0x8c1238, 0xff4d7a]); shield(ctx, s) }
// Splash mark (transparent background; the splash colour comes from app.config.ts)
png("splash.png", size: 512) { ctx, s in
  let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [hex(0x8c1238), hex(0xff4d7a)] as CFArray, locations: nil)!
  ctx.addPath(CGPath(roundedRect: CGRect(x: 56, y: 56, width: 400, height: 400), cornerWidth: 96, cornerHeight: 96, transform: nil)); ctx.clip()
  ctx.drawLinearGradient(g, start: CGPoint(x: 56, y: 456), end: CGPoint(x: 456, y: 56), options: [])
  ctx.resetClip(); shield(ctx, s, scale: 0.78)
}
// Decoy icons (invented brands only)
let decoys: [(String, [UInt32], String)] = [
  ("decoy-calc.png", [0x1c1c1e, 0x3a3a3c, 0x636366], "="), ("decoy-notely.png", [0xf5c542, 0xf7d774, 0xfbe9a6], "N"),
  ("decoy-skycast.png", [0x0b5bd3, 0x2f86f6, 0x7cc4ff], "☀︎"), ("decoy-ruchi.png", [0xb3341f, 0xe0612f, 0xf7a54c], "R"),
  ("decoy-raaga.png", [0x2c0b4f, 0x6a1fd0, 0xb07cff], "♪"), ("decoy-paylite.png", [0x053d33, 0x0d8a6a, 0x46d6a8], "₹"),
]
for (name, colors, glyph) in decoys {
  png(name, size: 1024) { ctx, s in
    gradient(ctx, s, colors)
    let font = NSFont.systemFont(ofSize: 520, weight: .bold)
    let ink: NSColor = name.contains("notely") ? NSColor(cgColor: hex(0x3a2a00))! : .white
    let str = NSAttributedString(string: glyph, attributes: [.font: font, .foregroundColor: ink])
    let sz = str.size()
    str.draw(at: NSPoint(x: s / 2 - sz.width / 2, y: s / 2 - sz.height / 2))
  }
}
print("icons written to \(out)")
