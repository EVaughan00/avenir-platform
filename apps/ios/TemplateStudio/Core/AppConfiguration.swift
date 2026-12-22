import Foundation

/// Build-time configuration from Config/*.xcconfig, read through Info.plist. A missing value is a
/// programmer error, so it crashes loudly.
enum AppConfiguration {
    static let apiBaseURL: URL = {
        guard let raw = optionalString("API_BASE_URL"), let url = URL(string: raw), url.host() != nil else {
            fatalError("API_BASE_URL is not set. Check Config/*.xcconfig.")
        }
        return url
    }()

    /// Set in Local.xcconfig; when present, Firebase Auth uses the emulator on this host.
    static let firebaseEmulatorHost = optionalString("FIREBASE_EMULATOR_HOST")
    static let firebaseAuthEmulatorPort = optionalString("FIREBASE_AUTH_EMULATOR_PORT").flatMap(Int.init) ?? 9619
    static let firebaseEmulatorProjectID = optionalString("FIREBASE_EMULATOR_PROJECT_ID") ?? "demo-template-studio"

    /// The OAuth client id from GoogleService-Info.plist. Nil hides Continue with Google in Prod.
    static let googleClientID = optionalString("GIDClientID")

    static var usesEmulator: Bool { firebaseEmulatorHost != nil }

    /// Checkout returns here. ASWebAuthenticationSession catches the scheme, so it needs no URL type.
    static let callbackScheme = Bundle.main.bundleIdentifier ?? "com.example.templatestudio"
    static var checkoutReturnURL: String { "\(callbackScheme)://checkout" }

    private static func optionalString(_ key: String) -> String? {
        guard let value = Bundle.main.object(forInfoDictionaryKey: key) as? String else { return nil }
        let trimmed = value.trimmingCharacters(in: .whitespaces)
        return trimmed.isEmpty || trimmed.contains("$(") ? nil : trimmed
    }
}
