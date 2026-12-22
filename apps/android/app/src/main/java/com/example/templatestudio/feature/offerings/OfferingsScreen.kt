package com.example.templatestudio.feature.offerings

import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.example.templatestudio.AppConfig
import com.example.templatestudio.LocalApp
import com.example.templatestudio.core.net.Offering
import com.example.templatestudio.core.ui.Format
import com.example.templatestudio.core.ui.Loaded
import com.example.templatestudio.core.ui.rememberActionRunner
import com.example.templatestudio.core.ui.rememberLoad

/** What the studio sells. Buy opens the payment provider's hosted checkout in a Custom Tab. */
@Composable
fun OfferingsScreen(modifier: Modifier) {
    val api = LocalApp.current.api
    val context = LocalContext.current
    val state = rememberLoad { api.offerings() }
    val actions = rememberActionRunner()

    Loaded(state) { offerings ->
        if (offerings.isEmpty()) {
            Text("Nothing for sale right now.", modifier.padding(24.dp))
            return@Loaded
        }
        LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(offerings, key = { it.id }) { offering ->
                OfferingCard(offering, busy = actions.running == offering.id) {
                    actions.run(offering.id) {
                        val url = AppConfig.reachable(api.checkout(offering.id))
                        CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(context, Uri.parse(url))
                    }
                }
            }
        }
    }
}

@Composable
private fun OfferingCard(offering: Offering, busy: Boolean, onBuy: () -> Unit) {
    OutlinedCard {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(Format.label(offering.kind), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary)
            Text(offering.name, style = MaterialTheme.typography.titleMedium)
            offering.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
            val terms = listOfNotNull(
                offering.sessions?.let { if (it == 1) "1 session" else "$it sessions" },
                offering.durationDays?.let { "valid $it days" },
            ).joinToString(" · ")
            if (terms.isNotEmpty()) {
                Text(terms, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(Format.money(offering.price), style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                Button(onClick = onBuy, enabled = !busy) { Text("Buy") }
            }
        }
    }
}
