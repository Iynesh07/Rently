package com.rently.app.core.designsystem

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Checkroom
import androidx.compose.material.icons.outlined.Laptop
import androidx.compose.material.icons.outlined.PedalBike
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.SportsMotorsports
import androidx.compose.material.icons.outlined.TwoWheeler
import androidx.compose.ui.graphics.vector.ImageVector

/** Maps the backend's category icon names (lucide) and slugs to Material icons. */
fun categoryIcon(icon: String?, slug: String?): ImageVector = when {
    slug == "motorcycles" -> Icons.Outlined.TwoWheeler
    slug == "motorcycle_riding_gear" -> Icons.Outlined.SportsMotorsports
    icon == "shirt" -> Icons.Outlined.Checkroom
    icon == "bike" -> Icons.Outlined.PedalBike
    icon == "camera" -> Icons.Outlined.PhotoCamera
    icon == "laptop" -> Icons.Outlined.Laptop
    icon == "book-open" -> Icons.AutoMirrored.Outlined.MenuBook
    icon == "wrench" -> Icons.Outlined.Build
    icon == "shield" -> Icons.Outlined.SportsMotorsports
    else -> Icons.Outlined.Category
}
