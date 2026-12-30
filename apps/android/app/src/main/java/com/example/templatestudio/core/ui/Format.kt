package com.example.templatestudio.core.ui

import com.example.templatestudio.core.net.Money
import com.example.templatestudio.core.net.Offering
import java.math.BigDecimal
import java.text.NumberFormat
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Currency

/**
 * Display formats. Times are shown in the offset the API sends (the studio's timezone), so a class at
 * 6 PM reads 6 PM wherever the phone is.
 */
object Format {
    private val time = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
    private val day = DateTimeFormatter.ofPattern("EEEE, MMM d")
    private val shortDay = DateTimeFormatter.ofPattern("EEE, MMM d")
    private val date = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)

    fun dayOf(iso: String): String = OffsetDateTime.parse(iso).format(day)

    fun timeRange(start: String, end: String): String =
        "${OffsetDateTime.parse(start).format(time)} – ${OffsetDateTime.parse(end).format(time)}"

    /** "Tue, Dec 22 · 6:00 PM" */
    fun dayAndTime(iso: String): String = OffsetDateTime.parse(iso).let { "${it.format(shortDay)} · ${it.format(time)}" }

    fun date(iso: String): String = OffsetDateTime.parse(iso).format(date)

    /** RepFlow sends lowercase ISO codes ("usd"). An unknown code shows as "49.00 XYZ". */
    fun money(money: Money): String {
        val code = money.currency.uppercase()
        val currency = runCatching { Currency.getInstance(code) }.getOrNull()
            ?: return "${BigDecimal.valueOf(money.amount, 2).toPlainString()} $code"
        return NumberFormat.getCurrencyInstance().apply { this.currency = currency }
            .format(BigDecimal.valueOf(money.amount, currency.defaultFractionDigits.coerceAtLeast(0)))
    }

    /** "$139.00 / month" for a membership, "$199.00" otherwise. */
    fun price(offering: Offering): String = money(offering.price) + offering.interval?.let { " / $it" }.orEmpty()

    /** "class_pack" → "Class pack" */
    fun label(code: String): String = code.replace('_', ' ').replaceFirstChar { it.uppercase() }
}
