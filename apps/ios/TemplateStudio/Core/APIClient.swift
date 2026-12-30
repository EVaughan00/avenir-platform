import Foundation

enum APIError: LocalizedError {
    /// The API's error envelope: `{ "error": { "code", "message" } }`.
    case server(status: Int, code: String, message: String)
    case transport
    case decoding

    var errorDescription: String? {
        switch self {
        case .server(_, _, let message): message
        case .transport: "Couldn't reach \(Brand.name). Check your connection and try again."
        case .decoding: "Something unexpected came back from the server. Please update the app."
        }
    }
}

/// The routes in docs/api.md. Every request carries a fresh Firebase ID token.
@MainActor
final class APIClient {
    private let baseURL: URL
    private let idToken: () async throws -> String
    private let unauthorized: () -> Void

    /// `unauthorized` runs on a 401: the API rejected the ID token (expired session, revoked or disabled account).
    init(baseURL: URL, idToken: @escaping () async throws -> String, unauthorized: @escaping () -> Void) {
        self.baseURL = baseURL
        self.idToken = idToken
        self.unauthorized = unauthorized
    }

    func business() async throws -> Business { try await get("v1/business") }
    func me() async throws -> Me { try await get("v1/me") }
    func myBookings() async throws -> [Booking] { (try await get("v1/me/bookings") as BookingsResponse).bookings }
    func schedule() async throws -> [Session] { (try await get("v1/schedule") as ScheduleResponse).sessions }
    func offerings() async throws -> [Offering] { (try await get("v1/offerings") as OfferingsResponse).offerings }

    func book(sessionId: String) async throws -> Booking {
        try decode(try await send("POST", "v1/bookings", body: ["sessionId": sessionId]))
    }

    func cancelBooking(id: String) async throws {
        try await send("DELETE", "v1/bookings/\(id)")
    }

    func checkout(offeringId: String, installments: Bool, returnUrl: String) async throws -> Checkout {
        struct Body: Encodable { let offeringId: String; let installments: Bool; let returnUrl: String }
        return try decode(try await send("POST", "v1/checkout", body: Body(offeringId: offeringId, installments: installments, returnUrl: returnUrl)))
    }

    /// Cancels a membership at the end of its paid period, or keeps it.
    func setRenews(packageId: String, _ renews: Bool) async throws -> Me {
        try decode(try await send("PATCH", "v1/me/packages/\(packageId)", body: ["renews": renews]))
    }

    /// The provider's page for changing the card.
    func paymentPortal(returnUrl: String) async throws -> URL {
        (try decode(try await send("POST", "v1/me/payment-portal", body: ["returnUrl": returnUrl])) as PaymentPortalResponse).url
    }

    func deleteAccount() async throws {
        try await send("DELETE", "v1/me")
    }

    private func get<T: Decodable>(_ path: String) async throws -> T {
        try decode(try await send("GET", path))
    }

    @discardableResult
    private func send(_ method: String, _ path: String, body: (any Encodable)? = nil) async throws -> Data {
        var request = URLRequest(url: baseURL.appending(path: path), timeoutInterval: 30)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("Bearer \(try await idToken())", forHTTPHeaderField: "Authorization")
        if let body {
            request.httpBody = try JSONEncoder().encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            throw Task.isCancelled ? CancellationError() : APIError.transport
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { unauthorized() }
        guard (200..<300).contains(status) else { throw Self.serverError(status: status, data: data) }
        return data
    }

    private func decode<T: Decodable>(_ data: Data) throws -> T {
        do {
            return try Self.decoder.decode(T.self, from: data)
        } catch {
            throw APIError.decoding
        }
    }

    private static func serverError(status: Int, data: Data) -> APIError {
        struct Envelope: Decodable {
            struct Inner: Decodable { let code: String; let message: String }
            let error: Inner
        }
        let envelope = try? JSONDecoder().decode(Envelope.self, from: data)
        return .server(
            status: status,
            code: envelope?.error.code ?? "http_\(status)",
            message: envelope?.error.message ?? "Something went wrong (\(status))."
        )
    }

    /// ISO 8601 timestamps with offset, with or without fractional seconds.
    private static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let string = try decoder.singleValueContainer().decode(String.self)
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = formatter.date(from: string) { return date }
            formatter.formatOptions = [.withInternetDateTime]
            if let date = formatter.date(from: string) { return date }
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Bad date \(string)"))
        }
        return decoder
    }()
}
