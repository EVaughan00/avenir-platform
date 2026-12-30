package com.example.templatestudio.core.net

import kotlinx.serialization.Serializable

// The types in docs/api.md, limited to what the app reads.

/** [amount] is in minor units (cents). */
@Serializable
data class Money(val amount: Long, val currency: String)

/** Paying in monthly installments instead of at once. */
@Serializable
data class PaymentPlan(val installments: Int, val amount: Money)

@Serializable
data class Offering(
    val id: String,
    val name: String,
    val kind: String,
    val description: String? = null,
    val price: Money,
    /** How often a membership charges [price]: week, month or year. Null for a single payment. */
    val interval: String? = null,
    val paymentPlan: PaymentPlan? = null,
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
data class ClientPackage(
    /** The checkout's id, for a package bought at checkout. */
    val id: String,
    val name: String,
    val remainingSessions: Int? = null,
    val expiresAt: String? = null,
    /** Whether a running membership renews. Null for anything else. */
    val renews: Boolean? = null,
    /** The next charge, or the end of a membership that is canceling. */
    val renewsAt: String? = null,
)

/** The client's membership, in words RepFlow writes for them. */
@Serializable
data class Membership(
    val state: String,
    val name: String? = null,
    val label: String,
    val detail: String? = null,
    val action: String,
    val cardOnFile: Boolean,
) {
    val canUpdateCard: Boolean get() = cardOnFile || action == "update_card"
}

@Serializable
data class Client(
    val firstName: String,
    val lastName: String? = null,
    val status: String,
    val packages: List<ClientPackage> = emptyList(),
    val membership: Membership? = null,
)

@Serializable
data class Booking(
    val id: String,
    val sessionId: String,
    val name: String,
    val startsAt: String,
    val status: String,
)

/** Whether the account is linked to a client, and what to tell the person when it is not. */
@Serializable
data class ClientLink(val status: String, val message: String? = null)

@Serializable
data class Me(
    val email: String? = null,
    val displayName: String? = null,
    val role: String,
    val client: Client? = null,
    val clientLink: ClientLink,
)

@Serializable
internal data class OfferingsResponse(val offerings: List<Offering>)

@Serializable
internal data class ScheduleResponse(val sessions: List<Session>)

@Serializable
internal data class BookingsResponse(val bookings: List<Booking>)

@Serializable
internal data class BookingRequest(val sessionId: String)

@Serializable
internal data class CheckoutRequest(val offeringId: String, val installments: Boolean, val returnUrl: String)

/** The hosted page, and the id of the package once RepFlow grants it. */
@Serializable
data class Checkout(val url: String, val checkoutId: String)

@Serializable
internal data class RenewsRequest(val renews: Boolean)

@Serializable
internal data class PaymentPortalRequest(val returnUrl: String)

@Serializable
internal data class PaymentPortalResponse(val url: String)

@Serializable
internal data class ErrorResponse(val error: Detail) {
    @Serializable
    data class Detail(val code: String, val message: String)
}
