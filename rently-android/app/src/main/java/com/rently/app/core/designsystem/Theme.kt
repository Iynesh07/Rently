package com.rently.app.core.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.rently.app.core.datastore.ThemeMode

// Palette mirrors the web app: warm paper background, near-black ink, deep green brand accent.
private val Brand = Color(0xFF2F6F5E)
private val BrandSoft = Color(0xFFDCEFE8)
private val Paper = Color(0xFFFAF8F3)
private val Ink = Color(0xFF2A2622)
private val Line = Color(0xFFE6E1D6)
private val Muted = Color(0xFF6E675E)

private val LightColors = lightColorScheme(
    primary = Brand,
    onPrimary = Color.White,
    primaryContainer = BrandSoft,
    onPrimaryContainer = Color(0xFF123A30),
    secondary = Ink,
    onSecondary = Paper,
    secondaryContainer = Color(0xFFF0ECE3),
    onSecondaryContainer = Ink,
    tertiary = Color(0xFF8A5A1F),
    tertiaryContainer = Color(0xFFF6E7D0),
    onTertiaryContainer = Color(0xFF4A2F0A),
    background = Paper,
    onBackground = Ink,
    surface = Paper,
    onSurface = Ink,
    surfaceVariant = Color(0xFFF0ECE3),
    onSurfaceVariant = Muted,
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFF6F3EC),
    surfaceContainer = Color(0xFFF2EEE6),
    surfaceContainerHigh = Color(0xFFEDE8DF),
    surfaceContainerHighest = Color(0xFFE8E2D8),
    outline = Color(0xFFCFC8BB),
    outlineVariant = Line,
    error = Color(0xFFB3412F),
    errorContainer = Color(0xFFF9DED8),
    onErrorContainer = Color(0xFF5C1A10),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF8FD3BE),
    onPrimary = Color(0xFF00382C),
    primaryContainer = Color(0xFF1F4E42),
    onPrimaryContainer = BrandSoft,
    secondary = Color(0xFFE8E2D8),
    onSecondary = Ink,
    secondaryContainer = Color(0xFF34302B),
    onSecondaryContainer = Color(0xFFEDE8DF),
    tertiary = Color(0xFFF0C48A),
    tertiaryContainer = Color(0xFF5A3D12),
    onTertiaryContainer = Color(0xFFF6E7D0),
    background = Color(0xFF141414),
    onBackground = Color(0xFFF2EFEA),
    surface = Color(0xFF141414),
    onSurface = Color(0xFFF2EFEA),
    surfaceVariant = Color(0xFF2A2724),
    onSurfaceVariant = Color(0xFFBDB6AB),
    surfaceContainerLowest = Color(0xFF0F0F0F),
    surfaceContainerLow = Color(0xFF1B1A19),
    surfaceContainer = Color(0xFF201F1D),
    surfaceContainerHigh = Color(0xFF2A2826),
    surfaceContainerHighest = Color(0xFF353230),
    outline = Color(0xFF5A554F),
    outlineVariant = Color(0xFF3A3632),
)

/** Semantic colours not covered by Material roles (status chips, notes). */
@Immutable
data class ExtendedColors(
    val success: Color,
    val successContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val info: Color,
    val infoContainer: Color,
)

private val LightExtended = ExtendedColors(
    success = Color(0xFF1F6B4F), successContainer = Color(0xFFDDF1E7),
    warning = Color(0xFF8A5A1F), warningContainer = Color(0xFFF8EBD6),
    info = Color(0xFF2B5C8A), infoContainer = Color(0xFFDFEAF5),
)

private val DarkExtended = ExtendedColors(
    success = Color(0xFF8FD3BE), successContainer = Color(0xFF1F3D33),
    warning = Color(0xFFF0C48A), warningContainer = Color(0xFF4A3418),
    info = Color(0xFF9CC4EC), infoContainer = Color(0xFF1E3346),
)

val LocalExtendedColors = staticCompositionLocalOf { LightExtended }

private val base = Typography()
private val Display = FontFamily.SansSerif

private val RentlyTypography = Typography(
    displaySmall = base.displaySmall.copy(fontFamily = Display, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.5).sp),
    headlineLarge = base.headlineLarge.copy(fontFamily = Display, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.5).sp),
    headlineMedium = base.headlineMedium.copy(fontFamily = Display, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.3).sp),
    headlineSmall = base.headlineSmall.copy(fontFamily = Display, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.2).sp),
    titleLarge = base.titleLarge.copy(fontWeight = FontWeight.SemiBold),
    titleMedium = base.titleMedium.copy(fontWeight = FontWeight.SemiBold),
    titleSmall = base.titleSmall.copy(fontWeight = FontWeight.SemiBold),
    labelLarge = base.labelLarge.copy(fontWeight = FontWeight.SemiBold),
    bodyLarge = base.bodyLarge.copy(lineHeight = 24.sp),
    bodyMedium = base.bodyMedium.copy(lineHeight = 20.sp),
)

private val RentlyShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

val MonoStyle = TextStyle(fontFamily = FontFamily.Monospace)

@Composable
fun RentlyTheme(mode: ThemeMode = ThemeMode.System, content: @Composable () -> Unit) {
    val dark = when (mode) {
        ThemeMode.System -> isSystemInDarkTheme()
        ThemeMode.Light -> false
        ThemeMode.Dark -> true
    }
    val colors: ColorScheme = if (dark) DarkColors else LightColors
    androidx.compose.runtime.CompositionLocalProvider(LocalExtendedColors provides if (dark) DarkExtended else LightExtended) {
        MaterialTheme(colorScheme = colors, typography = RentlyTypography, shapes = RentlyShapes, content = content)
    }
}

object RentlyTheme {
    val extended: ExtendedColors
        @Composable get() = LocalExtendedColors.current
}
