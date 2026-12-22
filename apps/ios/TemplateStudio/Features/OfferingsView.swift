import AuthenticationServices
import SwiftUI

/// What the studio sells (`GET /v1/offerings`). Buy opens the provider's hosted checkout from
/// `POST /v1/checkout` in an ephemeral web authentication session, which closes when the checkout
/// redirects to the app's return URL with `checkout=success` or `checkout=cancelled`.
struct OfferingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.webAuthenticationSession) private var webAuthenticationSession
    @State private var offerings: [Offering] = []
    @State private var loaded = false
    @State private var busyID: String?
    @State private var error: String?
    @State private var completed = false

    var body: some View {
        NavigationStack {
            List(offerings) { offering in
                row(offering)
            }
            .brandBackground()
            .overlay {
                if loaded && offerings.isEmpty {
                    ContentUnavailableView("Nothing for sale yet", systemImage: "tag")
                }
            }
            .navigationTitle("Offerings")
            .task { await load() }
            .refreshable { await load() }
            .errorAlert($error)
            .alert("Thanks for your purchase", isPresented: $completed) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("It shows in Account once the payment is confirmed.")
            }
        }
    }

    private func row(_ offering: Offering) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(offering.name).font(.headline)
                Spacer()
                Text(offering.price.formatted).font(.headline).foregroundStyle(Brand.accent)
            }
            Text(details(offering)).font(.caption).foregroundStyle(Brand.muted)
            if let description = offering.description {
                Text(description).font(.subheadline)
            }
            Button {
                Task { await buy(offering) }
            } label: {
                Group {
                    if busyID == offering.id { ProgressView() } else { Text("Buy") }
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .disabled(busyID != nil)
            .padding(.top, 4)
        }
        .padding(.vertical, 4)
    }

    private func details(_ offering: Offering) -> String {
        var parts = [offering.kindLabel]
        if let sessions = offering.sessions { parts.append(sessions == 1 ? "1 session" : "\(sessions) sessions") }
        if let days = offering.durationDays { parts.append("valid \(days) days") }
        return parts.joined(separator: " · ")
    }

    private func load() async {
        do {
            offerings = try await model.api.offerings()
        } catch is CancellationError {
            return
        } catch {
            self.error = error.localizedDescription
        }
        loaded = true
    }

    private func buy(_ offering: Offering) async {
        busyID = offering.id
        defer { busyID = nil }
        do {
            let page = try await model.api.checkout(offeringId: offering.id, returnUrl: AppConfiguration.checkoutReturnURL)
            let returned = try await webAuthenticationSession.authenticate(
                using: page,
                callback: .customScheme(AppConfiguration.callbackScheme),
                preferredBrowserSession: .ephemeral,
                additionalHeaderFields: [:]
            )
            let outcome = URLComponents(url: returned, resolvingAgainstBaseURL: false)?
                .queryItems?.first { $0.name == "checkout" }?.value
            guard outcome == "success" else { return }
            completed = true
            try? await model.refreshMe()
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            return
        } catch {
            self.error = error.localizedDescription
        }
    }
}
