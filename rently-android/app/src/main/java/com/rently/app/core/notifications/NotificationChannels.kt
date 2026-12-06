package com.rently.app.core.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.content.getSystemService
import com.rently.app.R

object NotificationChannels {
    const val BOOKINGS = "bookings"
    const val MESSAGES = "messages"
    const val GENERAL = "general"

    fun create(context: Context) {
        val manager = context.getSystemService<NotificationManager>() ?: return
        manager.createNotificationChannels(
            listOf(
                NotificationChannel(BOOKINGS, context.getString(R.string.channel_bookings), NotificationManager.IMPORTANCE_HIGH)
                    .apply { description = context.getString(R.string.channel_bookings_desc) },
                NotificationChannel(MESSAGES, context.getString(R.string.channel_messages), NotificationManager.IMPORTANCE_HIGH)
                    .apply { description = context.getString(R.string.channel_messages_desc) },
                NotificationChannel(GENERAL, context.getString(R.string.channel_general), NotificationManager.IMPORTANCE_DEFAULT)
                    .apply { description = context.getString(R.string.channel_general_desc) },
            ),
        )
    }

    /** Maps a backend notification_type to a channel. */
    fun channelFor(type: String): String = when {
        type == "message" -> MESSAGES
        type.startsWith("booking") || type.startsWith("payment") || type.startsWith("rental") ||
            type.startsWith("return") || type.startsWith("claim") || type.startsWith("handover") || type.startsWith("refund") -> BOOKINGS
        else -> GENERAL
    }
}
