package com.example.templatestudio.core.net

import com.example.templatestudio.AppConfig
import com.example.templatestudio.core.auth.AuthFailure
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/** A failed API call, with the message to show. */
class ApiException(message: String) : Exception(message)

/** The message to show for any failure. */
val Throwable.userMessage: String
    get() = message?.takeIf { this is ApiException || this is AuthFailure } ?: "Something went wrong. Please try again."

/** The routes in docs/api.md the app uses. Every request carries the Firebase ID token when signed in. */
class Api(private val token: suspend () -> String?, baseUrl: String = AppConfig.apiBaseUrl) {
    private val base = baseUrl.toHttpUrl()
    private val http = OkHttpClient.Builder().callTimeout(30, TimeUnit.SECONDS).build()
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    suspend fun offerings(): List<Offering> = json.decodeFromString<OfferingsResponse>(call("GET", "v1", "offerings")).offerings

    /** The next seven days, the API's default range. */
    suspend fun schedule(): List<Session> = json.decodeFromString<ScheduleResponse>(call("GET", "v1", "schedule")).sessions

    suspend fun me(): Me = json.decodeFromString(call("GET", "v1", "me"))

    /** Upcoming bookings, soonest first. */
    suspend fun myBookings(): List<Booking> = json.decodeFromString<BookingsResponse>(call("GET", "v1", "me", "bookings")).bookings

    suspend fun book(sessionId: String) {
        call("POST", "v1", "bookings", body = json.encodeToString(BookingRequest(sessionId)))
    }

    suspend fun cancel(bookingId: String) {
        call("DELETE", "v1", "bookings", bookingId)
    }

    /** The hosted checkout page to open in a browser. After payment it redirects to [AppConfig.CHECKOUT_RETURN_URL]. */
    suspend fun checkout(offeringId: String, installments: Boolean): Checkout =
        json.decodeFromString(call("POST", "v1", "checkout", body = json.encodeToString(CheckoutRequest(offeringId, installments, AppConfig.CHECKOUT_RETURN_URL))))

    /** Cancels a membership at the end of its paid period, or keeps it. */
    suspend fun setRenews(packageId: String, renews: Boolean): Me =
        json.decodeFromString(call("PATCH", "v1", "me", "packages", packageId, body = json.encodeToString(RenewsRequest(renews))))

    /** The provider's page for changing the card. It returns to [AppConfig.CARD_RETURN_URL]. */
    suspend fun paymentPortal(): String =
        json.decodeFromString<PaymentPortalResponse>(call("POST", "v1", "me", "payment-portal", body = json.encodeToString(PaymentPortalRequest(AppConfig.CARD_RETURN_URL)))).url

    suspend fun deleteAccount() {
        call("DELETE", "v1", "me")
    }

    private suspend fun call(method: String, vararg path: String, body: String? = null): String {
        val url = base.newBuilder().apply { path.forEach(::addPathSegment) }.build()
        val request = Request.Builder()
            .url(url)
            .header("Accept", "application/json")
            .apply { token()?.let { header("Authorization", "Bearer $it") } }
            .method(method, body?.toRequestBody(jsonType))
            .build()
        return withContext(Dispatchers.IO) {
            try {
                http.newCall(request).execute().use { response ->
                    val text = response.body.string()
                    if (!response.isSuccessful) throw ApiException(errorMessage(response.code, text))
                    text
                }
            } catch (_: IOException) {
                throw ApiException(
                    if (AppConfig.emulatorHost != null) "Couldn't reach the API at ${AppConfig.apiBaseUrl}. Is it running?"
                    else "Couldn't reach the server. Check your connection and try again."
                )
            }
        }
    }

    private fun errorMessage(status: Int, body: String): String =
        runCatching { json.decodeFromString<ErrorResponse>(body).error.message }.getOrNull()?.ifBlank { null }
            ?: "Something went wrong ($status)."

    private companion object {
        val jsonType = "application/json".toMediaType()
    }
}
