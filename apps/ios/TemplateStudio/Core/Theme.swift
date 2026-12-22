import SwiftUI

/// The brand, from brand.config.json at the repo root.
enum Brand {
    static let name = "Template Studio"
    static let tagline = "Strength, coaching and community in one place."

    static let primary = Color(hex: "#1F3A5F")
    static let accent = Color(hex: "#E07A5F")
    static let background = Color(hex: "#FAF8F5")
    static let surface = Color(hex: "#FFFFFF")
    static let text = Color(hex: "#1B1B1F")
    static let muted = Color(hex: "#6B6B76")
}

extension Color {
    /// `#RRGGBB`.
    init(hex: String) {
        let value = UInt32(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0
        self.init(
            red: Double((value >> 16) & 0xFF) / 255,
            green: Double((value >> 8) & 0xFF) / 255,
            blue: Double(value & 0xFF) / 255
        )
    }
}

extension View {
    /// The brand background behind a List or Form.
    func brandBackground() -> some View {
        scrollContentBackground(.hidden).background(Brand.background)
    }
}
