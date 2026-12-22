package com.example.templatestudio.core.net

import kotlinx.serialization.Serializable

// The types in docs/api.md, limited to what the app reads.

/** [amount] is in minor units (cents). */
@Serializable
data class Money(val amount: Long, val currency: String)

@Serializable
data class Offering(
    val id: String,
    val name: String,
    val kind: String,
    val description: String? = null,
    val price: Money,
    val sessions: Int? = null,
    val durationDays: Int? = null,
)

@Serializable
data class Session(
    val id: String,
    val name: String,
    val startsAt: String,
    val endsAt: String,
    val staffName: String? = null,
    val location: String? = null,
    val capacity: Int,
    val spotsLeft: Int,
)

@Serializable
data class ClientPackage(val name: String, val remainingSessions: Int? = null, val expiresAt: String? = null)

@Serializable
data class Client(
    val firstName: String,
    val lastName: String? = null,
    val status: String,
    val packages: List<ClientPackage> = emptyList(),
)

@Serializable
data class Booking(
    val id: String,
    val sessionId: String,
    val name: String,
    val startsAt: String,
    val status: String,
)

@Serializable
data class Me(val email: String? = null, val displayName: String? = null, val role: String, val client: Client? = null)

@Serializable
internal data class OfferingsResponse(val offerings: List<Offering>)

@Serializable
internal data class ScheduleResponse(val sessions: List<Session>)

@Serializable
internal data class BookingsResponse(val bookings: List<Booking>)

@Serializable
internal data class BookingRequest(val sessionId: String)

@Serializable
internal data class CheckoutRequest(val offeringId: String, val returnUrl: String)

@Serializable
internal data class CheckoutResponse(val url: String)

@Serializable
internal data class ErrorResponse(val error: Detail) {
    @Serializable
    data class Detail(val code: String, val message: String)
}
