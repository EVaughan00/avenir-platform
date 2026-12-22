import SwiftUI

/// The next seven days of classes and appointments (`GET /v1/schedule`) in the business time zone, with book
/// and cancel.
struct ScheduleView: View {
    @Environment(AppModel.self) private var model
    @State private var sessions: [Session] = []
    @State private var bookings: [Booking] = []
    @State private var loaded = false
    @State private var busyID: String?
    @State private var error: String?

    private var days: [(day: Date, sessions: [Session])] {
        var calendar = Calendar.current
        calendar.timeZone = model.timeZone
        return Dictionary(grouping: sessions) { calendar.startOfDay(for: $0.startsAt) }
            .map { ($0.key, $0.value.sorted { $0.startsAt < $1.startsAt }) }
            .sorted { $0.day < $1.day }
    }

    var body: some View {
        NavigationStack {
            List(days, id: \.day) { day in
                Section(day.day.formatted(.dateTime.weekday(.wide).month().day().in(model.timeZone))) {
                    ForEach(day.sessions) { session in
                        row(session, booking: bookings.first { $0.sessionId == session.id && $0.isActive })
                    }
                }
            }
            .brandBackground()
            .overlay {
                if loaded && sessions.isEmpty {
                    ContentUnavailableView("Nothing scheduled", systemImage: "calendar", description: Text("No classes or appointments in the next week."))
                }
            }
            .navigationTitle("Schedule")
            .task { await load() }
            .refreshable { await load() }
            .errorAlert($error)
        }
    }

    private func row(_ session: Session, booking: Booking?) -> some View {
        let time = Date.FormatStyle(date: .omitted, time: .shortened).in(model.timeZone)
        return HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(session.name).font(.headline)
                Text("\(session.startsAt.formatted(time)) – \(session.endsAt.formatted(time))")
                    .font(.subheadline)
                Text([session.staffName, session.location].compactMap { $0 }.joined(separator: " · "))
                    .font(.caption)
                    .foregroundStyle(Brand.muted)
                Text(session.spotsLeft == 1 ? "1 spot left" : "\(session.spotsLeft) spots left")
                    .font(.caption)
                    .foregroundStyle(session.spotsLeft == 0 ? Brand.accent : Brand.muted)
            }
            Spacer()
            if busyID == session.id {
                ProgressView()
            } else if let booking {
                Button("Cancel", role: .destructive) { Task { await cancel(booking) } }
                    .buttonStyle(.bordered)
                    .disabled(busyID != nil)
            } else if model.me?.client != nil {
                Button("Book") { Task { await book(session) } }
                    .buttonStyle(.borderedProminent)
                    .disabled(busyID != nil || session.spotsLeft == 0 || session.startsAt <= .now)
            }
        }
    }

    /// The schedule is public; bookings need a RepFlow client, which an admin account may not have.
    private func load() async {
        do {
            async let sessions = model.api.schedule()
            async let bookings = model.me?.client == nil ? [] : model.api.myBookings()
            (self.sessions, self.bookings) = try await (sessions, bookings)
        } catch is CancellationError {
            return
        } catch {
            self.error = error.localizedDescription
        }
        loaded = true
    }

    private func book(_ session: Session) async {
        busyID = session.id
        defer { busyID = nil }
        do {
            _ = try await model.api.book(sessionId: session.id)
        } catch {
            self.error = error.localizedDescription
        }
        await load()
    }

    private func cancel(_ booking: Booking) async {
        busyID = booking.sessionId
        defer { busyID = nil }
        do {
            try await model.api.cancelBooking(id: booking.id)
        } catch {
            self.error = error.localizedDescription
        }
        await load()
    }
}
