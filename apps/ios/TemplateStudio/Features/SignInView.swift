import AuthenticationServices
import SwiftUI

/// Email sign in and create account, Sign in with Apple, Sign in with Google. Apple and Google need the
/// production Firebase project, so a Local build shows them with a clear message instead of failing inside
/// the system sheet. A Prod build without a Google client id hides Google.
struct SignInView: View {
    @Environment(AppModel.self) private var model
    @State private var isCreatingAccount = false
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var error: String?
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                VStack(spacing: 6) {
                    Text(Brand.name).font(.largeTitle.bold()).foregroundStyle(Brand.primary)
                    Text(Brand.tagline).foregroundStyle(Brand.muted)
                }
                .multilineTextAlignment(.center)
                .padding(.top, 48)
                .padding(.bottom, 16)

                Picker("Mode", selection: $isCreatingAccount) {
                    Text("Sign in").tag(false)
                    Text("Create account").tag(true)
                }
                .pickerStyle(.segmented)

                if isCreatingAccount {
                    field { TextField("Name", text: $name).textContentType(.name) }
                }
                field {
                    TextField("Email", text: $email)
                        .textContentType(.emailAddress)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
                field {
                    SecureField("Password", text: $password)
                        .textContentType(isCreatingAccount ? .newPassword : .password)
                }

                Button {
                    submit()
                } label: {
                    Text(isCreatingAccount ? "Create account" : "Sign in").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(!canSubmit)

                Text("or").foregroundStyle(Brand.muted)

                appleButton
                if AppConfiguration.usesEmulator || model.auth.isGoogleAvailable {
                    googleButton
                }

                if let error {
                    Text(error).font(.callout).foregroundStyle(.red).multilineTextAlignment(.center)
                }
                if AppConfiguration.usesEmulator {
                    Text("Local build: email sign-in uses the Firebase Auth emulator. Apple and Google need the production Firebase project.")
                        .font(.footnote)
                        .foregroundStyle(Brand.muted)
                        .multilineTextAlignment(.center)
                }
            }
            .padding(24)
        }
        .onSubmit { if canSubmit { submit() } }
        .background { Brand.background.ignoresSafeArea() }
        .onChange(of: isCreatingAccount) { error = nil }
    }

    private var canSubmit: Bool { !busy && email.contains("@") && password.count >= 6 }

    private func field(@ViewBuilder _ content: () -> some View) -> some View {
        content()
            .padding(14)
            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 10))
    }

    @ViewBuilder
    private var appleButton: some View {
        if model.auth.isAppleAvailable {
            SignInWithAppleButton(.continue) { request in
                model.auth.prepareAppleRequest(request)
            } onCompletion: { result in
                switch result {
                case .success(let authorization):
                    run { try await model.auth.signInWithApple(authorization) }
                case .failure(let failure):
                    if (failure as? ASAuthorizationError)?.code != .canceled { error = failure.localizedDescription }
                }
            }
            .frame(height: 50)
            .disabled(busy)
        } else {
            Button { error = AuthError.appleUnavailable.errorDescription } label: {
                Label("Continue with Apple", systemImage: "apple.logo").frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
            .controlSize(.large)
        }
    }

    private var googleButton: some View {
        Button {
            run { try await model.auth.signInWithGoogle() }
        } label: {
            Label("Continue with Google", systemImage: "g.circle").frame(maxWidth: .infinity)
        }
        .buttonStyle(.bordered)
        .controlSize(.large)
        .disabled(busy)
    }

    private func submit() {
        let email = email.trimmingCharacters(in: .whitespaces)
        let name = name.trimmingCharacters(in: .whitespaces)
        run {
            if isCreatingAccount {
                try await model.auth.createAccount(name: name, email: email, password: password)
            } else {
                try await model.auth.signIn(email: email, password: password)
            }
        }
    }

    private func run(_ action: @escaping @MainActor () async throws -> Void) {
        busy = true
        error = nil
        Task {
            defer { busy = false }
            do { try await action() } catch { self.error = error.localizedDescription }
        }
    }
}
