import AuthenticationServices
import SwiftUI

extension WebAuthenticationSession {
    /// Opens a payment provider's page, which returns to the app's callback scheme. Nil when the person closes it.
    func open(_ page: URL) async throws -> URL? {
        do {
            return try await authenticate(
                using: page,
                callback: .customScheme(AppConfiguration.callbackScheme),
                preferredBrowserSession: .ephemeral,
                additionalHeaderFields: [:]
            )
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            return nil
        }
    }
}
