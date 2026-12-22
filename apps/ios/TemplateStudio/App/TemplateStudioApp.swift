import SwiftUI

@main
struct TemplateStudioApp: App {
    @State private var model: AppModel

    init() {
        FirebaseSetup.configure()
        _model = State(initialValue: AppModel())
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(Brand.primary)
                .onOpenURL { _ = model.auth.handle($0) }
                .onAppear { model.auth.start() }
        }
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Group {
            switch model.phase {
            case .launching, .loading:
                ProgressView()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Brand.background)
            case .signedOut:
                SignInView()
            case .failed(let message):
                StartupErrorView(message: message)
            case .ready where model.needsEmailVerification:
                VerifyEmailView()
            case .ready:
                TabView {
                    Tab("Schedule", systemImage: "calendar") { ScheduleView() }
                    Tab("Offerings", systemImage: "tag") { OfferingsView() }
                    Tab("Account", systemImage: "person.crop.circle") { AccountView() }
                }
            }
        }
        .task(id: model.auth.user?.uid ?? (model.auth.isReady ? "signed-out" : "launching")) {
            await model.authChanged()
        }
    }
}

private struct StartupErrorView: View {
    @Environment(AppModel.self) private var model
    let message: String

    var body: some View {
        VStack(spacing: 16) {
            Text("We couldn't load your account").font(.title2.bold())
            Text(message).foregroundStyle(Brand.muted).multilineTextAlignment(.center)
            Button("Try again") { Task { await model.loadMe() } }
                .buttonStyle(.borderedProminent)
            Button("Sign out") { model.auth.signOut() }
            if AppConfiguration.usesEmulator {
                Text("Local build: is the API running on \(AppConfiguration.apiBaseURL.absoluteString)?")
                    .font(.footnote)
                    .foregroundStyle(Brand.muted)
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Brand.background)
    }
}

private struct VerifyEmailView: View {
    @Environment(AppModel.self) private var model
    @State private var message: String?
    @State private var busy = false

    var body: some View {
        VStack(spacing: 16) {
            Text("Verify your email").font(.title2.bold())
            Text("We sent a link to \(model.me?.email ?? "your email"). Open it, then come back here.")
                .foregroundStyle(Brand.muted)
                .multilineTextAlignment(.center)
            Button("I've verified") {
                run {
                    try await model.checkEmailVerified()
                    if model.needsEmailVerification { message = "Not verified yet. Open the link in the email first." }
                }
            }
                .buttonStyle(.borderedProminent)
            Button("Resend email") { run { try await model.auth.sendEmailVerification(); message = "Sent." } }
            Button("Sign out") { model.auth.signOut() }
            if let message {
                Text(message).font(.footnote).foregroundStyle(Brand.muted)
            }
        }
        .disabled(busy)
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Brand.background)
    }

    private func run(_ action: @escaping @MainActor () async throws -> Void) {
        busy = true
        message = nil
        Task {
            defer { busy = false }
            do { try await action() } catch { message = error.localizedDescription }
        }
    }
}

extension View {
    /// Shows a non-nil message as an alert and clears it on dismiss.
    func errorAlert(_ message: Binding<String?>) -> some View {
        alert("Something went wrong", isPresented: Binding(
            get: { message.wrappedValue != nil },
            set: { if !$0 { message.wrappedValue = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(message.wrappedValue ?? "")
        }
    }
}
