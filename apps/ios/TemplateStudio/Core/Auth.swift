import AuthenticationServices
import CryptoKit
@preconcurrency import FirebaseAuth
import FirebaseCore
@preconcurrency import GoogleSignIn
import Observation
import UIKit

enum FirebaseSetup {
    /// Local: the Auth emulator with placeholder options, so no GoogleService-Info.plist is needed.
    /// Prod: GoogleService-Info-Prod.plist from Config/Firebase.
    @MainActor
    static func configure() {
        guard FirebaseApp.app() == nil else { return }
        if let host = AppConfiguration.firebaseEmulatorHost {
            let options = FirebaseOptions(googleAppID: "1:000000000000:ios:0000000000000000", gcmSenderID: "000000000000")
            options.projectID = AppConfiguration.firebaseEmulatorProjectID
            options.apiKey = "AIzaLocalEmulatorOnlyKey000000000000000"
            FirebaseApp.configure(options: options)
            Auth.auth().useEmulator(withHost: host, port: AppConfiguration.firebaseAuthEmulatorPort)
        } else {
            guard let path = Bundle.main.path(forResource: "GoogleService-Info-Prod", ofType: "plist"),
                  let options = FirebaseOptions(contentsOfFile: path) else {
                fatalError("GoogleService-Info-Prod.plist is missing from Config/Firebase. Download it from the Firebase console.")
            }
            FirebaseApp.configure(options: options)
        }
        if let clientID = AppConfiguration.googleClientID {
            GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID: clientID)
        }
    }
}

enum AuthError: LocalizedError {
    case appleUnavailable
    case googleUnavailable
    case missingToken

    var errorDescription: String? {
        switch self {
        case .appleUnavailable: "Sign in with Apple needs the production Firebase project and a signed build. Use email in this build."
        case .googleUnavailable: "Google sign-in needs the production Firebase project. Use email in this build."
        case .missingToken: "The sign-in didn't return a token. Please try again."
        }
    }
}

/// Firebase Auth: email and password, Sign in with Apple, Sign in with Google. The API verifies the ID token.
@MainActor
@Observable
final class AuthModel {
    private(set) var user: FirebaseAuth.User?
    private(set) var isReady = false
    @ObservationIgnored private var handle: AuthStateDidChangeListenerHandle?
    /// Holds back the new user until its display name is set, so the first /v1/me sees the name.
    @ObservationIgnored private var isCreatingAccount = false
    @ObservationIgnored private var appleNonce: String?

    var isGoogleAvailable: Bool { AppConfiguration.googleClientID != nil }
    /// The Auth emulator doesn't accept Apple identity tokens.
    var isAppleAvailable: Bool { !AppConfiguration.usesEmulator }

    func start() {
        guard handle == nil else { return }
        handle = Auth.auth().addStateDidChangeListener { [weak self] _, user in
            MainActor.assumeIsolated {
                guard let self, !self.isCreatingAccount else { return }
                self.user = user
                self.isReady = true
            }
        }
    }

    func signIn(email: String, password: String) async throws {
        user = try await Auth.auth().signIn(withEmail: email, password: password).user
    }

    func createAccount(name: String, email: String, password: String) async throws {
        isCreatingAccount = true
        defer { isCreatingAccount = false }
        let created = try await Auth.auth().createUser(withEmail: email, password: password).user
        if !name.isEmpty {
            let change = created.createProfileChangeRequest()
            change.displayName = name
            try? await change.commitChanges()
            _ = try? await created.getIDTokenResult(forcingRefresh: true)
        }
        user = created
    }

    func signInWithGoogle() async throws {
        guard isGoogleAvailable, let presenter = UIApplication.shared.topViewController else {
            throw AuthError.googleUnavailable
        }
        let result: GIDSignInResult
        do {
            result = try await GIDSignIn.sharedInstance.signIn(withPresenting: presenter)
        } catch let error as GIDSignInError where error.code == .canceled {
            return
        }
        guard let idToken = result.user.idToken?.tokenString else { throw AuthError.missingToken }
        let credential = GoogleAuthProvider.credential(withIDToken: idToken, accessToken: result.user.accessToken.tokenString)
        user = try await Auth.auth().signIn(with: credential).user
    }

    func prepareAppleRequest(_ request: ASAuthorizationAppleIDRequest) {
        let nonce = Self.randomNonce()
        appleNonce = nonce
        request.requestedScopes = [.fullName, .email]
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    func signInWithApple(_ authorization: ASAuthorization) async throws {
        guard let apple = authorization.credential as? ASAuthorizationAppleIDCredential,
              let token = apple.identityToken.flatMap({ String(data: $0, encoding: .utf8) }),
              let nonce = appleNonce else {
            throw AuthError.missingToken
        }
        let credential = OAuthProvider.appleCredential(withIDToken: token, rawNonce: nonce, fullName: apple.fullName)
        user = try await Auth.auth().signIn(with: credential).user
    }

    func idToken() async throws -> String {
        guard let user = Auth.auth().currentUser else { throw AuthError.missingToken }
        return try await user.getIDToken()
    }

    func handle(_ url: URL) -> Bool { GIDSignIn.sharedInstance.handle(url) }

    func signOut() {
        try? Auth.auth().signOut()
        GIDSignIn.sharedInstance.signOut()
        user = nil
    }

    /// Random string Firebase checks against the SHA-256 that Apple embeds in the identity token.
    private static func randomNonce(length: Int = 32) -> String {
        let charset = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
        return String((0..<length).map { _ in charset.randomElement()! })
    }
}

private extension UIApplication {
    var topViewController: UIViewController? {
        let scene = connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
        var top = scene?.keyWindow?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}
