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

/// Paying in monthly installments instead of at once.
struct PaymentPlan: Decodable, Hashable {
    let installments: Int
    let amount: Money

    var terms: String { "\(installments) monthly payments of \(amount.formatted)" }
}

struct Offering: Decodable, Identifiable {
    let id: String
    let name: String
    let kind: String
    let description: String?
    let price: Money
    /// How often a membership charges `price` (`week`, `month` or `year`); nil for a single payment.
    let interval: String?
    let paymentPlan: PaymentPlan?
    let sessions: Int?
    let durationDays: Int?

    var priceLabel: String { interval.map { "\(price.formatted) / \($0)" } ?? price.formatted }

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

struct ClientPackage: Decodable, Hashable, Identifiable {
    /// The checkout's id, for a package bought at checkout.
    let id: String
    let offeringId: String
    let name: String
    let remainingSessions: Int?
    let expiresAt: Date?
    /// Whether a running membership renews; nil for anything else.
    let renews: Bool?
    /// The next charge, or the end of a membership that is canceling.
    let renewsAt: Date?
}

/// The client's membership, in words RepFlow writes for them.
struct Membership: Decodable {
    let state: String
    let name: String?
    let label: String
    let detail: String?
    let action: String
    let cardOnFile: Bool

    var canUpdateCard: Bool { cardOnFile || action == "update_card" }
}

struct Client: Decodable {
    let id: String
    let firstName: String
    let lastName: String?
    let email: String?
    let phone: String?
    let status: String
    let packages: [ClientPackage]
    let membership: Membership?
}

/// Whether the account is linked to a client, and what to tell the person when it is not.
struct ClientLink: Decodable {
    let status: String
    let message: String?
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
    let clientLink: ClientLink

    var name: String {
        if let client { return [client.firstName, client.lastName].compactMap { $0 }.joined(separator: " ") }
        return displayName ?? email ?? "Your account"
    }
}

struct OfferingsResponse: Decodable { let offerings: [Offering] }
struct ScheduleResponse: Decodable { let sessions: [Session] }
struct BookingsResponse: Decodable { let bookings: [Booking] }
struct Checkout: Decodable {
    let url: URL
    /// The id of the package once RepFlow grants it.
    let checkoutId: String
}
struct PaymentPortalResponse: Decodable { let url: URL }

extension Date.FormatStyle {
    /// This style in another time zone, such as the business's.
    func `in`(_ zone: TimeZone) -> Self {
        var style = self
        style.timeZone = zone
        return style
    }
}
