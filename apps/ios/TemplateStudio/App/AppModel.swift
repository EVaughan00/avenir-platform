import Foundation
import Observation

/// The session: Firebase auth state, the API client, and the account from `GET /v1/me`.
@MainActor
@Observable
final class AppModel {
    enum Phase: Equatable {
        case launching
        case signedOut
        case loading
        case ready
        case failed(String)
    }

    let auth = AuthModel()
    let api: APIClient
    private(set) var phase: Phase = .launching
    private(set) var me: Me?

    init() {
        let auth = auth
        api = APIClient(baseURL: AppConfiguration.apiBaseURL) { try await auth.idToken() }
    }

    /// Called whenever the Firebase user changes.
    func authChanged() async {
        guard auth.isReady else { return }
        guard auth.user != nil else {
            me = nil
            phase = .signedOut
            return
        }
        await loadMe()
    }

    /// The first `GET /v1/me` links the account to its RepFlow client, so it runs before any other screen.
    func loadMe() async {
        phase = .loading
        do {
            me = try await api.me()
            phase = .ready
        } catch {
            phase = .failed(error.localizedDescription)
        }
    }

    func refreshMe() async throws {
        me = try await api.me()
    }

    func signOut() {
        auth.signOut()
    }
}
