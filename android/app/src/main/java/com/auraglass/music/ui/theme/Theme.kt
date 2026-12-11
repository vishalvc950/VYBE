package com.auraglass.music.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val VibeColorScheme = darkColorScheme(
    primary = ElectricViolet,
    onPrimary = Color.Black,
    primaryContainer = SurfaceCard,
    onPrimaryContainer = IcyLavender,
    secondary = AccentCyan,
    onSecondary = Color.Black,
    secondaryContainer = SurfaceCard,
    onSecondaryContainer = IcyLavender,
    tertiary = AccentPink,
    onTertiary = Color.Black,
    background = SurfaceAbyss,
    onBackground = TextPrimary,
    surface = SurfaceElevation,
    onSurface = TextPrimary,
    surfaceVariant = SurfaceCard,
    onSurfaceVariant = TextSecondary,
    outline = TextTertiary,
    outlineVariant = GlassBorder,
    error = ErrorRed,
    onError = Color.Black,
    scrim = Scrim,
)

@Composable
fun VibeTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = VibeColorScheme,
        typography = VibeTypography,
        content = content,
    )
}
