package com.example.templatestudio.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.templatestudio.LocalApp
import com.example.templatestudio.core.net.Booking
import com.example.templatestudio.core.net.ClientPackage
import com.example.templatestudio.core.net.Me
import com.example.templatestudio.core.ui.Format
import com.example.templatestudio.core.ui.Loaded
import com.example.templatestudio.core.ui.LocalSnackbar
import com.example.templatestudio.core.ui.rememberActionRunner
import com.example.templatestudio.core.ui.rememberLoad
import java.time.OffsetDateTime

private class Account(val me: Me, val bookings: List<Booking>)

/** Name, packages, upcoming bookings and sign out. */
@Composable
fun AccountScreen(modifier: Modifier) {
    val app = LocalApp.current
    val state = rememberLoad {
        val me = app.api.me()
        // Without a client record (an unverified email), the API refuses the bookings route.
        val bookings = if (me.client == null) emptyList() else app.api.myBookings()
        val now = OffsetDateTime.now()
        Account(me, bookings.filter { it.status == "booked" && OffsetDateTime.parse(it.startsAt).isAfter(now) })
    }
    val actions = rememberActionRunner()
    val snackbar = LocalSnackbar.current

    Column(modifier.fillMaxSize()) {
        Column(Modifier.weight(1f)) {
            Loaded(state) { account ->
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { Profile(account.me) }
                    val client = account.me.client
                    if (client == null) {
                        if (!app.auth.emailVerified) item {
                            VerifyEmail(
                                busy = actions.running != null,
                                onResend = { actions.run("resend") { app.auth.sendVerificationEmail(); snackbar.showSnackbar("Verification email sent.") } },
                                onVerified = { actions.run("verified") { app.auth.refreshVerification(); state.reload() } },
                            )
                        }
                        return@LazyColumn
                    }
                    section("Packages", client.packages, empty = "No packages yet. Buy one under Offerings.") {
                        PackageCard(it)
                    }
                    section("Upcoming bookings", account.bookings, empty = "Nothing booked. Find a class under Schedule.") { booking ->
                        BookingCard(booking, busy = actions.running == booking.id) {
                            actions.run(booking.id) { app.api.cancel(booking.id); state.reload() }
                        }
                    }
                }
            }
        }
        OutlinedButton(onClick = app.auth::signOut, modifier = Modifier.fillMaxWidth().padding(16.dp)) { Text("Sign out") }
    }
}

@Composable
private fun Profile(me: Me) {
    val client = me.client
    val name = client?.let { listOfNotNull(it.firstName, it.lastName).joinToString(" ") } ?: me.displayName ?: me.email.orEmpty()
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(name, style = MaterialTheme.typography.headlineSmall)
        me.email?.takeIf { it != name }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
        client?.let { Text(Format.label(it.status), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary) }
        if (me.role == "admin") {
            Text("Admin tools are on the web app.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun VerifyEmail(busy: Boolean, onResend: () -> Unit, onVerified: () -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth().padding(top = 16.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Verify your email", style = MaterialTheme.typography.titleSmall)
            Text(
                "Open the link we sent to your email to connect your studio account, then come back here.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onVerified, enabled = !busy) { Text("I've verified") }
                TextButton(onClick = onResend, enabled = !busy) { Text("Resend email") }
            }
        }
    }
}

private fun <T> LazyListScope.section(title: String, rows: List<T>, empty: String, row: @Composable (T) -> Unit) {
    item { Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 16.dp)) }
    if (rows.isEmpty()) {
        item { Text(empty, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    } else {
        items(rows) { row(it) }
    }
}

@Composable
private fun PackageCard(pkg: ClientPackage) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(pkg.name, style = MaterialTheme.typography.titleSmall)
            val terms = listOfNotNull(
                pkg.remainingSessions?.let { "$it sessions left" } ?: "Unlimited",
                pkg.expiresAt?.let { "expires ${Format.date(it)}" },
            ).joinToString(" · ")
            Text(terms, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun BookingCard(booking: Booking, busy: Boolean, onCancel: () -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Row(Modifier.padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(booking.name, style = MaterialTheme.typography.titleSmall)
                Text(Format.dayAndTime(booking.startsAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            TextButton(onClick = onCancel, enabled = !busy) { Text("Cancel") }
        }
    }
}
