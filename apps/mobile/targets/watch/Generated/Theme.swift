// GENERATED from packages/ui-tokens — do not edit. Run: npm run watch-assets
import SwiftUI

extension Color {
  init(hex: UInt32) { self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255) }
}

/// The watch is always dark (OLED); the light palette is kept for the phone-side previews.
enum Theme {
  static let bg = Color(hex: 0x0b0b10)
  static let canvas = Color(hex: 0x101017)
  static let surface = Color(hex: 0x17171f)
  static let surface2 = Color(hex: 0x1d1d27)
  static let surface3 = Color(hex: 0x262632)
  static let ink = Color(hex: 0xf4f3f7)
  static let ink2 = Color(hex: 0xc4c3cc)
  static let muted = Color(hex: 0x7d7c88)
  static let line = Color(red: 1, green: 1, blue: 1).opacity(0.07)
  static let line2 = Color(red: 1, green: 1, blue: 1).opacity(0.14)
  static let accent = Color(hex: 0xff3d67)
  static let accentInk = Color(hex: 0xffffff)
  static let accentSoft = Color(red: 1, green: 0.23921568627450981, blue: 0.403921568627451).opacity(0.16)
  static let success = Color(hex: 0x2fd08f)
  static let successSoft = Color(red: 0.1843137254901961, green: 0.8156862745098039, blue: 0.5607843137254902).opacity(0.14)
  static let warning = Color(hex: 0xffad3b)
  static let warningSoft = Color(red: 1, green: 0.6784313725490196, blue: 0.23137254901960785).opacity(0.14)
  static let info = Color(hex: 0xa08bff)
  static let infoSoft = Color(red: 0.6274509803921569, green: 0.5450980392156862, blue: 1).opacity(0.16)
  static let sky = Color(hex: 0x5a9bff)
  static let skySoft = Color(red: 0.35294117647058826, green: 0.6078431372549019, blue: 1).opacity(0.16)
  static let darkCard = Color(hex: 0x000000)
  static let onDark = Color(hex: 0xffffff)
  static let scrim = Color(red: 0, green: 0, blue: 0).opacity(0.55)
  enum Light {
    static let bg = Color(hex: 0xf2f0ed)
    static let canvas = Color(hex: 0xf7f6f4)
    static let surface = Color(hex: 0xffffff)
    static let surface2 = Color(hex: 0xf5f4f2)
    static let surface3 = Color(hex: 0xebe9e6)
    static let ink = Color(hex: 0x111114)
    static let ink2 = Color(hex: 0x4a4a52)
    static let muted = Color(hex: 0x94949c)
    static let line = Color(red: 0.06666666666666667, green: 0.06666666666666667, blue: 0.0784313725490196).opacity(0.07)
    static let line2 = Color(red: 0.06666666666666667, green: 0.06666666666666667, blue: 0.0784313725490196).opacity(0.13)
    static let accent = Color(hex: 0xe5254f)
    static let accentInk = Color(hex: 0xffffff)
    static let accentSoft = Color(hex: 0xfde7ec)
    static let success = Color(hex: 0x12a06a)
    static let successSoft = Color(hex: 0xe2f5ec)
    static let warning = Color(hex: 0xe98a0c)
    static let warningSoft = Color(hex: 0xfdf0db)
    static let info = Color(hex: 0x6e56cf)
    static let infoSoft = Color(hex: 0xeeebfb)
    static let sky = Color(hex: 0x2f7bff)
    static let skySoft = Color(hex: 0xe5efff)
    static let darkCard = Color(hex: 0x111114)
    static let onDark = Color(hex: 0xffffff)
    static let scrim = Color(red: 0.0392156862745098, green: 0.0392156862745098, blue: 0.054901960784313725).opacity(0.38)
  }
  static let gradients: [String: [Color]] = [
    "dusk": [Color(hex: 0x06060d), Color(hex: 0x15113a), Color(hex: 0x3c30b8)],
    "ember": [Color(hex: 0x2b0704), Color(hex: 0x8e1f0a), Color(hex: 0xef6c25)],
    "sky": [Color(hex: 0x03071a), Color(hex: 0x0b2785), Color(hex: 0x2c78ff)],
    "peach": [Color(hex: 0xb4470c), Color(hex: 0xe5731d), Color(hex: 0xf7a54c)],
    "rose": [Color(hex: 0x1d040c), Color(hex: 0x7d1033), Color(hex: 0xe5254f)],
    "mint": [Color(hex: 0x02110c), Color(hex: 0x0a4f3b), Color(hex: 0x1fae7c)],
    "violet": [Color(hex: 0x241a5e), Color(hex: 0x5b4bd6), Color(hex: 0xa99bff)],
  ]
  static func gradient(_ name: String) -> LinearGradient {
    LinearGradient(colors: gradients[name] ?? [accent, accent], startPoint: .topLeading, endPoint: .bottomTrailing)
  }
}
