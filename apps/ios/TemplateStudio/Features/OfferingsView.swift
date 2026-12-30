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
    @State private var purchase: Purchase?

    private enum Purchase { case ready, confirming }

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
            .alert("Thanks for your purchase", isPresented: Binding(get: { purchase != nil }, set: { if !$0 { purchase = nil } }), presenting: purchase) { _ in
                Button("OK", role: .cancel) {}
            } message: { purchase in
                Text(purchase == .ready ? "Your package is ready to use." : "It shows in Account once the payment is confirmed.")
            }
        }
    }

    private func row(_ offering: Offering) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(offering.name).font(.headline)
                Spacer()
                Text(offering.priceLabel).font(.headline).foregroundStyle(Brand.accent)
            }
            Text(details(offering)).font(.caption).foregroundStyle(Brand.muted)
            if let description = offering.description {
                Text(description).font(.subheadline)
            }
            Button {
                Task { await buy(offering) }
            } label: {
                Group {
                    if busyID == offering.id { ProgressView() } else { Text(offering.interval == nil ? "Buy" : "Join") }
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .disabled(busyID != nil)
            .padding(.top, 4)
            if let plan = offering.paymentPlan {
                Button("Or \(plan.terms)") { Task { await buy(offering, installments: true) } }
                    .buttonStyle(.borderless)
                    .font(.subheadline)
                    .frame(maxWidth: .infinity)
                    .disabled(busyID != nil)
            }
        }
        .padding(.vertical, 4)
    }

    private func details(_ offering: Offering) -> String {
        var parts = [offering.kindLabel]
        if let sessions = offering.sessions { parts.append((sessions == 1 ? "1 session" : "\(sessions) sessions") + (offering.interval.map { " a \($0)" } ?? "")) }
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

    private func buy(_ offering: Offering, installments: Bool = false) async {
        busyID = offering.id
        defer { busyID = nil }
        do {
            let checkout = try await model.api.checkout(
                offeringId: offering.id, installments: installments, returnUrl: AppConfiguration.checkoutReturnURL
            )
            let returned = try await webAuthenticationSession.authenticate(
                using: checkout.url,
                callback: .customScheme(AppConfiguration.callbackScheme),
                preferredBrowserSession: .ephemeral,
                additionalHeaderFields: [:]
            )
            let outcome = URLComponents(url: returned, resolvingAgainstBaseURL: false)?
                .queryItems?.first { $0.name == "checkout" }?.value
            guard outcome == "success" else { return }
            purchase = try await model.waitForPackage(id: checkout.checkoutId) ? .ready : .confirming
        } catch is CancellationError {
            return
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            return
        } catch {
            self.error = error.localizedDescription
        }
    }
}
