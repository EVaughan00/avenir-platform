package com.example.templatestudio.feature.schedule

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.templatestudio.LocalApp
import com.example.templatestudio.core.net.Booking
import com.example.templatestudio.core.net.Session
import com.example.templatestudio.core.ui.Format
import com.example.templatestudio.core.ui.Loaded
import com.example.templatestudio.core.ui.rememberActionRunner
import com.example.templatestudio.core.ui.rememberLoad
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope

private class Schedule(val sessions: List<Session>, val bookingBySession: Map<String, Booking>)

/** The next seven days of classes and appointments, with Book, or Cancel for the ones already booked. */
@Composable
fun ScheduleScreen(modifier: Modifier) {
    val api = LocalApp.current.api
    val state = rememberLoad {
        coroutineScope {
            val sessions = async { api.schedule() }
            // Without a client record (an unverified email), the API refuses the bookings route.
            val bookings = if (api.me().client == null) emptyList() else api.myBookings()
            Schedule(sessions.await(), bookings.filter { it.status == "booked" }.associateBy { it.sessionId })
        }
    }
    val actions = rememberActionRunner()

    Loaded(state) { schedule ->
        if (schedule.sessions.isEmpty()) {
            Text("Nothing on the schedule this week.", modifier.padding(24.dp))
            return@Loaded
        }
        LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            schedule.sessions.groupBy { Format.dayOf(it.startsAt) }.forEach { (day, sessions) ->
                item(key = day) {
                    Text(day, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp))
                }
                items(sessions, key = { it.id }) { session ->
                    val booking = schedule.bookingBySession[session.id]
                    SessionCard(
                        session = session,
                        booked = booking != null,
                        busy = actions.running == session.id,
                        onBook = { actions.run(session.id) { api.book(session.id); state.reload() } },
                        onCancel = { booking?.let { actions.run(session.id) { api.cancel(it.id); state.reload() } } },
                    )
                }
            }
        }
    }
}

@Composable
private fun SessionCard(session: Session, booked: Boolean, busy: Boolean, onBook: () -> Unit, onCancel: () -> Unit) {
    OutlinedCard {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(session.name, style = MaterialTheme.typography.titleMedium)
                Text(Format.timeRange(session.startsAt, session.endsAt), style = MaterialTheme.typography.bodyMedium)
                val details = listOfNotNull(session.staffName, session.location).joinToString(" · ")
                if (details.isNotEmpty()) {
                    Text(details, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text(
                    if (booked) "You're booked" else "${session.spotsLeft} of ${session.capacity} spots left",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (booked) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            when {
                booked -> OutlinedButton(onClick = onCancel, enabled = !busy) { Text("Cancel") }
                session.spotsLeft > 0 -> Button(onClick = onBook, enabled = !busy) { Text("Book") }
                else -> Text("Full", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
