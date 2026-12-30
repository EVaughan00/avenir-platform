import AuthenticationServices
import SwiftUI

/// The account from `GET /v1/me`: membership, packages, upcoming bookings from `GET /v1/me/bookings`, sign out and
/// delete account.
struct AccountView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.webAuthenticationSession) private var webAuthenticationSession
    @State private var bookings: [Booking] = []
    @State private var error: String?
    @State private var busy = false
    @State private var canceling: ClientPackage?
    @State private var confirmsDelete = false

    var body: some View {
        NavigationStack {
            List {
                if let me = model.me {
                    Section {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(me.name).font(.title3.bold())
                            if let email = me.email {
                                Text(email).foregroundStyle(Brand.muted)
                            }
                        }
                    }
                    if me.role == "client", me.client == nil, let message = me.clientLink.message {
                        Section { Text(message) }
                    }
                    if let membership = me.client?.membership {
                        Section("Membership") { membershipRow(membership) }
                    }
                    Section("Packages") {
                        let packages = me.client?.packages ?? []
                        if packages.isEmpty {
                            Text("No packages yet. Buy one in Offerings.").foregroundStyle(Brand.muted)
                        }
                        ForEach(packages) { packageRow($0) }
                    }
                    if me.role != "client" {
                        Section {
                            Text("Staff tools are in the web app.").foregroundStyle(Brand.muted)
                        }
                    }
                }
                Section("Upcoming") {
                    let upcoming = bookings.filter { $0.isActive && $0.endsAt > .now }
                    if upcoming.isEmpty {
                        Text("Nothing booked. Find a class in Schedule.").foregroundStyle(Brand.muted)
                    }
                    ForEach(upcoming) { booking in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(booking.name).font(.headline)
                            Text(booking.startsAt.formatted(.dateTime.weekday(.wide).month().day().hour().minute().in(model.timeZone)))
                                .font(.caption)
                                .foregroundStyle(Brand.muted)
                        }
                    }
                }
                Section {
                    Button("Sign out") { model.auth.signOut() }
                    Button("Delete account", role: .destructive) { confirmsDelete = true }
                }
            }
            .disabled(busy)
            .brandBackground()
            .navigationTitle("Account")
            .task { await load() }
            .refreshable { await load() }
            .errorAlert($error)
            .alert("Cancel \(canceling?.name ?? "membership")?", isPresented: Binding(
                get: { canceling != nil }, set: { if !$0 { canceling = nil } }
            ), presenting: canceling) { package in
                Button("Cancel membership", role: .destructive) { run { try await model.setRenews(package, false) } }
                Button("Keep it", role: .cancel) {}
            } message: { package in
                Text("You keep it until \(package.renewsAt.map(date) ?? "the end of the period you paid for").")
            }
            .alert("Delete your account?", isPresented: $confirmsDelete) {
                Button("Delete account", role: .destructive) { run { try await model.deleteAccount() } }
                Button("Keep account", role: .cancel) {}
            } message: {
                Text("Any membership stops renewing and you can no longer sign in. This can't be undone.")
            }
        }
    }

    private func membershipRow(_ membership: Membership) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(membership.name ?? membership.label).font(.headline)
                Spacer()
                Text(membership.label).font(.caption.bold()).foregroundStyle(membership.state == "past_due" ? Brand.accent : Brand.muted)
            }
            if let detail = membership.detail {
                Text(detail).font(.caption).foregroundStyle(Brand.muted)
            }
            if membership.canUpdateCard {
                Button("Update card") { run { try await updateCard() } }
                    .buttonStyle(.borderless)
                    .padding(.top, 4)
            }
        }
    }

    private func packageRow(_ package: ClientPackage) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(package.name).font(.headline)
                Text(summary(package)).font(.caption).foregroundStyle(Brand.muted)
            }
            Spacer()
            if let renews = package.renews {
                Button(renews ? "Cancel" : "Keep it") {
                    if renews { canceling = package } else { run { try await model.setRenews(package, true) } }
                }
                .buttonStyle(.borderless)
            }
        }
    }

    /// Opens the provider's card page, which returns to the app's callback scheme.
    private func updateCard() async throws {
        let page = try await model.api.paymentPortal(returnUrl: AppConfiguration.checkoutReturnURL)
        do {
            _ = try await webAuthenticationSession.authenticate(
                using: page,
                callback: .customScheme(AppConfiguration.callbackScheme),
                preferredBrowserSession: .ephemeral,
                additionalHeaderFields: [:]
            )
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            // Closing the page is a normal way back, with or without a new card.
        }
        try await model.refreshMe()
    }

    private func run(_ action: @escaping @MainActor () async throws -> Void) {
        busy = true
        Task {
            defer { busy = false }
            do { try await action() } catch { self.error = error.localizedDescription }
        }
    }

    private func date(_ date: Date) -> String {
        date.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted).in(model.timeZone))
    }

    private func summary(_ package: ClientPackage) -> String {
        let remaining = package.remainingSessions.map { $0 == 1 ? "1 session left" : "\($0) sessions left" } ?? "Unlimited"
        if let renews = package.renews, let renewsAt = package.renewsAt {
            return "\(remaining) · \(renews ? "renews" : "ends") \(date(renewsAt))"
        }
        return package.expiresAt.map { "\(remaining) · expires \(date($0))" } ?? remaining
    }

    private func load() async {
        do {
            async let me: Void = model.refreshMe()
            async let bookings = model.me?.client == nil ? [] : model.api.myBookings()
            (_, self.bookings) = try await (me, bookings)
        } catch is CancellationError {
            return
        } catch {
            self.error = error.localizedDescription
        }
    }
}
