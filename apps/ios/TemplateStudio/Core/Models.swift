import Foundation

// Types from docs/api.md.

struct Money: Decodable, Hashable {
    /// Minor units (cents).
    let amount: Int
    let currency: String

    var formatted: String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.currencyCode = currency.uppercased()
        let value = Decimal(amount) / pow(10, formatter.maximumFractionDigits)
        return formatter.string(from: value as NSDecimalNumber) ?? "\(value) \(currency)"
    }
}

struct Business: Decodable {
    let name: String
    let timezone: String
}

struct Offering: Decodable, Identifiable {
    let id: String
    let name: String
    let kind: String
    let description: String?
    let price: Money
    let sessions: Int?
    let durationDays: Int?

    var kindLabel: String {
        switch kind {
        case "intro": "Intro offer"
        case "class_pack": "Class pack"
        case "membership": "Membership"
        case "appointment": "Appointment"
        default: kind.replacingOccurrences(of: "_", with: " ").capitalized
        }
    }
}

struct Session: Decodable, Identifiable {
    let id: String
    let kind: String
    let name: String
    let startsAt: Date
    let endsAt: Date
    let staffName: String?
    let location: String?
    let capacity: Int
    let spotsLeft: Int
}

struct ClientPackage: Decodable, Hashable {
    let offeringId: String
    let name: String
    let remainingSessions: Int?
    let expiresAt: Date?
}

struct Client: Decodable {
    let id: String
    let firstName: String
    let lastName: String?
    let email: String?
    let phone: String?
    let status: String
    let packages: [ClientPackage]
}

struct Booking: Decodable, Identifiable {
    let id: String
    let sessionId: String
    let kind: String
    let name: String
    let startsAt: Date
    let endsAt: Date
    let status: String

    var isActive: Bool { status == "booked" }
}

struct Me: Decodable {
    let uid: String
    let email: String?
    let displayName: String?
    let role: String
    let client: Client?

    var name: String {
        if let client { return [client.firstName, client.lastName].compactMap { $0 }.joined(separator: " ") }
        return displayName ?? email ?? "Your account"
    }
}

struct OfferingsResponse: Decodable { let offerings: [Offering] }
struct ScheduleResponse: Decodable { let sessions: [Session] }
struct BookingsResponse: Decodable { let bookings: [Booking] }
struct CheckoutResponse: Decodable { let url: URL }

extension Date.FormatStyle {
    /// This style in another time zone, such as the business's.
    func `in`(_ zone: TimeZone) -> Self {
        var style = self
        style.timeZone = zone
        return style
    }
}
