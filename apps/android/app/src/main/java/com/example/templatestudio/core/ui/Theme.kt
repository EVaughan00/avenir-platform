package com.example.templatestudio.core.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver

/** The colors in brand.config.json. res/values/colors.xml repeats the ones needed before Compose draws. */
object Brand {
    val primary = Color(0xFF1F3A5F)
    val accent = Color(0xFFE07A5F)
    val background = Color(0xFFFAF8F5)
    val surface = Color(0xFFFFFFFF)
    val text = Color(0xFF1B1B1F)
    val muted = Color(0xFF6B6B76)
}

private val line = Brand.muted.copy(alpha = 0.25f).compositeOver(Brand.background)
private val accentSoft = Brand.accent.copy(alpha = 0.18f).compositeOver(Brand.surface)

private val colors = lightColorScheme(
    primary = Brand.primary,
    onPrimary = Color.White,
    secondary = Brand.accent,
    onSecondary = Color.White,
    secondaryContainer = accentSoft,
    onSecondaryContainer = Brand.text,
    background = Brand.background,
    onBackground = Brand.text,
    surface = Brand.background,
    onSurface = Brand.text,
    onSurfaceVariant = Brand.muted,
    surfaceContainerLowest = Brand.surface,
    surfaceContainerLow = Brand.surface,
    surfaceContainer = Brand.surface,
    surfaceContainerHigh = Brand.surface,
    surfaceContainerHighest = Brand.surface,
    outline = Brand.muted,
    outlineVariant = line,
)

@Composable
fun StudioTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors, content = content)
}
