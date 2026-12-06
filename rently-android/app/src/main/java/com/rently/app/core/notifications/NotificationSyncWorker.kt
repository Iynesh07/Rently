package com.rently.app.core.notifications

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.hilt.work.HiltWorker
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.rently.app.MainActivity
import com.rently.app.R
import com.rently.app.core.datastore.SessionStore
import com.rently.app.core.datastore.SettingsStore
import com.rently.app.core.network.ApiException
import com.rently.app.core.network.NotificationDto
import com.rently.app.core.network.RentlyApi
import com.rently.app.core.network.ServerConfig
import com.rently.app.core.util.Dates
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Polls GET /notifications and posts system notifications for new unread items.
 * Firebase Cloud Messaging is not configured for this build, so this is the delivery mechanism (every ~15 minutes,
 * plus immediately after sign-in and when the app starts).
 */
@HiltWorker
class NotificationSyncWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val api: RentlyApi,
    private val sessions: SessionStore,
    private val settings: SettingsStore,
    private val server: ServerConfig,
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        sessions.load()
        if (sessions.current() == null) return Result.success()
        val prefs = settings.snapshot()
        server.apply(prefs.serverUrl)
        return try {
            val items = api.notifications(1).items
            val newest = items.maxByOrNull { Dates.parse(it.createdAt)?.toInstant()?.toEpochMilli() ?: 0L } ?: return Result.success()
            val lastSeen = Dates.parse(prefs.lastNotificationSeenAt)?.toInstant()
            if (lastSeen != null) {
                items
                    .filter { it.readAt == null && (Dates.parse(it.createdAt)?.toInstant()?.isAfter(lastSeen) == true) }
                    .sortedBy { it.createdAt }
                    .takeLast(5)
                    .forEach { post(applicationContext, it) }
            }
            settings.setLastNotificationSeen(newest.createdAt)
            Result.success()
        } catch (e: ApiException) {
            Result.success()
        } catch (e: IOException) {
            Result.retry()
        }
    }

    companion object {
        private const val PERIODIC = "notification-sync"
        private const val NOW = "notification-sync-now"

        private val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun schedule(context: Context) {
            val wm = WorkManager.getInstance(context)
            wm.enqueueUniquePeriodicWork(
                PERIODIC,
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<NotificationSyncWorker>(15, TimeUnit.MINUTES).setConstraints(constraints).build(),
            )
            wm.enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<NotificationSyncWorker>().setConstraints(constraints).build())
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(PERIODIC)
        }

        fun canPost(context: Context): Boolean =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

        fun post(context: Context, item: NotificationDto) {
            if (!canPost(context)) return
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(MainActivity.EXTRA_LINK, item.link)
            }
            val pending = PendingIntent.getActivity(
                context, item.id.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val notification = NotificationCompat.Builder(context, NotificationChannels.channelFor(item.notificationType))
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(item.title)
                .setContentText(item.body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(item.body))
                .setAutoCancel(true)
                .setContentIntent(pending)
                .setColor(ContextCompat.getColor(context, R.color.brand))
                .build()
            try {
                NotificationManagerCompat.from(context).notify(item.id.hashCode(), notification)
            } catch (_: SecurityException) {
                // Permission revoked between the check and the post.
            }
        }
    }
}
