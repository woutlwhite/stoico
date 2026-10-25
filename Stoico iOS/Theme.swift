import SwiftUI
import UIKit

/// Colors and fonts copied from the web app's CSS, with the same light and dark values.
enum Theme {
    static let background = dynamic(light: 0xF5EFE3, dark: 0x1B1815)
    static let ink = dynamic(light: 0x2B2620, dark: 0xECE4D4)
    static let muted = dynamic(light: 0x756B5E, dark: 0xA39887)
    static let accent = dynamic(light: 0x9A4A2F, dark: 0xD9805F)
    static let line = dynamic(light: 0xD9CFBC, dark: 0x3A342C)
    static let card = dynamic(light: 0xFBF7EE, dark: 0x231F1B)

    /// The web app's serif ("Iowan Old Style"), scaled with Dynamic Type.
    static func serif(_ size: CGFloat, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom("Iowan Old Style", size: size, relativeTo: style)
    }

    /// Builds a color that switches between light and dark mode like the CSS media query.
    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { traits in
            uiColor(traits.userInterfaceStyle == .dark ? dark : light)
        })
    }

    private static func uiColor(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1)
    }
}

/// The web app's rounded pill button: card background, thin border, ink text.
struct PillButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline)
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 22)
            .padding(.vertical, 11)
            .frame(minHeight: 44)
            .background(Theme.card, in: Capsule())
            .overlay(Capsule().strokeBorder(Theme.line, lineWidth: 1))
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}
