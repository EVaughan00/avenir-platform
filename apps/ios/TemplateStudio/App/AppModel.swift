import Foundation
import Observation

/// The session: Firebase auth state, the API client, the account from `GET /v1/me`, and the business time zone
/// that sessions display in.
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
    private(set) var timeZone: TimeZone = .current

    init() {
        let auth = auth
        api = APIClient(baseURL: AppConfiguration.apiBaseURL, idToken: { try await auth.idToken() }, unauthorized: { auth.signOut() })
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
        async let business = try? api.business()
        do {
            me = try await api.me()
            if let zone = await business.flatMap({ TimeZone(identifier: $0.timezone) }) { timeZone = zone }
            phase = .ready
        } catch is CancellationError {
            return
        } catch {
            phase = .failed(error.localizedDescription)
        }
    }

    func refreshMe() async throws {
        me = try await api.me()
    }

    /// Asks for the account again until RepFlow has granted the package a checkout paid for. False when it takes longer.
    func waitForPackage(id: String) async throws -> Bool {
        for attempt in 0..<10 {
            if attempt > 0 { try await Task.sleep(for: .seconds(2)) }
            try? await refreshMe()
            if me?.client?.packages.contains(where: { $0.id == id }) == true { return true }
        }
        return false
    }

    func setRenews(_ package: ClientPackage, _ renews: Bool) async throws {
        me = try await api.setRenews(packageId: package.id, renews)
    }

    func deleteAccount() async throws {
        try await api.deleteAccount()
        auth.signOut()
    }

    /// The email matches an existing client, so the API links it only after verification.
    var needsEmailVerification: Bool {
        me?.role == "client" && me?.clientLink.status == "verify_email"
    }

    func checkEmailVerified() async throws {
        try await auth.reloadUser()
        try await refreshMe()
    }
}
