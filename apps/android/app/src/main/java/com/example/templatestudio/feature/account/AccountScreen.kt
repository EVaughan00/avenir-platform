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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.example.templatestudio.LocalApp
import com.example.templatestudio.core.net.ApiException
import com.example.templatestudio.core.net.Booking
import com.example.templatestudio.core.net.ClientPackage
import com.example.templatestudio.core.net.Me
import com.example.templatestudio.core.net.Membership
import com.example.templatestudio.core.ui.Format
import com.example.templatestudio.core.ui.Loaded
import com.example.templatestudio.core.ui.LocalSnackbar
import com.example.templatestudio.core.ui.openPage
import com.example.templatestudio.core.ui.rememberActionRunner
import com.example.templatestudio.core.ui.rememberLoad
import kotlinx.coroutines.delay
import java.time.OffsetDateTime

private data class Account(val me: Me, val bookings: List<Booking>)

/** Name, membership, packages, upcoming bookings, sign out and delete account. */
@Composable
fun AccountScreen(modifier: Modifier) {
    val app = LocalApp.current
    val context = LocalContext.current
    val state = rememberLoad {
        val me = app.api.me()
        // Without a client record (an unverified email), the API refuses the bookings route.
        val bookings = if (me.client == null) emptyList() else app.api.myBookings()
        val now = OffsetDateTime.now()
        Account(me, bookings.filter { it.status == "booked" && OffsetDateTime.parse(it.startsAt).isAfter(now) })
    }
    fun show(me: Me) { state.value = state.value?.copy(me = me) }
    val actions = rememberActionRunner()
    val snackbar = LocalSnackbar.current
    var canceling by remember { mutableStateOf<ClientPackage?>(null) }
    var confirmsDelete by remember { mutableStateOf(false) }

    // After a paid checkout, asks for the account until RepFlow has granted the package.
    LaunchedEffect(Unit) {
        val id = app.awaitedPackage ?: return@LaunchedEffect
        app.awaitedPackage = null
        repeat(10) {
            delay(2_000)
            val me = try { app.api.me() } catch (_: ApiException) { return@repeat }
            show(me)
            if (me.client?.packages.orEmpty().any { it.id == id }) {
                snackbar.showSnackbar("Thanks for your purchase. Your package is ready to use.")
                return@LaunchedEffect
            }
        }
        snackbar.showSnackbar("Thanks for your purchase. It shows here once the payment is confirmed.")
    }

    Column(modifier.fillMaxSize()) {
        Column(Modifier.weight(1f)) {
            Loaded(state) { account ->
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { Profile(account.me) }
                    val client = account.me.client
                    if (client == null) {
                        val link = account.me.clientLink
                        if (account.me.role == "client" && link.status == "verify_email") item {
                            VerifyEmail(
                                busy = actions.running != null,
                                onResend = { actions.run("resend") { app.auth.sendVerificationEmail(); snackbar.showSnackbar("Verification email sent.") } },
                                onVerified = { actions.run("verified") { app.auth.refreshVerification(); state.reload() } },
                            )
                        } else link.message?.let { message ->
                            item { Text(message, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 16.dp)) }
                        }
                        return@LazyColumn
                    }
                    client.membership?.let { membership ->
                        section("Membership", listOf(membership), empty = "") {
                            MembershipCard(it, busy = actions.running != null) {
                                actions.run("card") { openPage(context, app.api.paymentPortal()) }
                            }
                        }
                    }
                    section("Packages", client.packages, empty = "No packages yet. Buy one under Offerings.") {
                        PackageCard(it, busy = actions.running != null) { renews ->
                            if (renews) actions.run(it.id) { show(app.api.setRenews(it.id, true)) } else canceling = it
                        }
                    }
                    section("Upcoming bookings", account.bookings, empty = "Nothing booked. Find a class under Schedule.") { booking ->
                        BookingCard(booking, busy = actions.running == booking.id) {
                            actions.run(booking.id) { app.api.cancel(booking.id); state.reload() }
                        }
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = app.auth::signOut, modifier = Modifier.weight(1f)) { Text("Sign out") }
            TextButton(onClick = { confirmsDelete = true }, enabled = actions.running == null) {
                Text("Delete account", color = MaterialTheme.colorScheme.error)
            }
        }
    }

    canceling?.let { pkg ->
        Confirm(
            title = "Cancel ${pkg.name}?",
            text = "You keep it until ${pkg.renewsAt?.let(Format::date) ?: "the end of the period you paid for"}.",
            confirm = "Cancel membership", dismiss = "Keep it", onDismiss = { canceling = null },
        ) { actions.run(pkg.id) { show(app.api.setRenews(pkg.id, false)) } }
    }
    if (confirmsDelete) {
        Confirm(
            title = "Delete your account?",
            text = "Your upcoming bookings are cancelled, any membership stops renewing and you can no longer sign in. This can't be undone.",
            confirm = "Delete account", dismiss = "Keep account", onDismiss = { confirmsDelete = false },
        ) { actions.run("delete") { app.api.deleteAccount(); app.auth.signOut() } }
    }
}

@Composable
private fun Confirm(title: String, text: String, confirm: String, dismiss: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = { TextButton(onClick = { onDismiss(); onConfirm() }) { Text(confirm) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(dismiss) } },
    )
}

@Composable
private fun MembershipCard(membership: Membership, busy: Boolean, onUpdateCard: () -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(membership.name ?: membership.label, style = MaterialTheme.typography.titleSmall)
            Text(membership.label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary)
            membership.detail?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            if (membership.canUpdateCard) TextButton(onClick = onUpdateCard, enabled = !busy) { Text("Update card") }
        }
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
        if (me.role != "client") {
            Text("Staff tools are on the web app.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
private fun PackageCard(pkg: ClientPackage, busy: Boolean, onRenews: (Boolean) -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(pkg.name, style = MaterialTheme.typography.titleSmall)
            val terms = listOfNotNull(
                pkg.remainingSessions?.let { "$it sessions left" } ?: "Unlimited",
                if (pkg.renews == null) pkg.expiresAt?.let { "expires ${Format.date(it)}" }
                else pkg.renewsAt?.let { "${if (pkg.renews) "renews" else "ends"} ${Format.date(it)}" },
            ).joinToString(" · ")
            Text(terms, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            pkg.renews?.let { renews ->
                TextButton(onClick = { onRenews(!renews) }, enabled = !busy) { Text(if (renews) "Cancel" else "Keep it") }
            }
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
