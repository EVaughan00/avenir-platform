import SwiftUI

/// The account from `GET /v1/me`, its packages, upcoming bookings from `GET /v1/me/bookings`, and sign out.
struct AccountView: View {
    @Environment(AppModel.self) private var model
    @State private var bookings: [Booking] = []
    @State private var error: String?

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
                    Section("Packages") {
                        let packages = me.client?.packages ?? []
                        if packages.isEmpty {
                            Text("No packages yet. Buy one in Offerings.").foregroundStyle(Brand.muted)
                        }
                        ForEach(Array(packages.enumerated()), id: \.offset) { _, package in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(package.name).font(.headline)
                                Text(summary(package)).font(.caption).foregroundStyle(Brand.muted)
                            }
                        }
                    }
                    if me.role == "admin" {
                        Section {
                            Text("Admin tools are in the web app.").foregroundStyle(Brand.muted)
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
                    Button("Sign out", role: .destructive) { model.auth.signOut() }
                }
            }
            .brandBackground()
            .navigationTitle("Account")
            .task { await load() }
            .refreshable { await load() }
            .errorAlert($error)
        }
    }

    private func summary(_ package: ClientPackage) -> String {
        let remaining = package.remainingSessions.map { $0 == 1 ? "1 session left" : "\($0) sessions left" } ?? "Unlimited"
        guard let expiresAt = package.expiresAt else { return remaining }
        return "\(remaining) · expires \(expiresAt.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted).in(model.timeZone)))"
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
