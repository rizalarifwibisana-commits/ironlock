package com.ironlock.app.blocker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.ironlock.app.MainActivity
import com.ironlock.app.data.IronLockDatabase
import com.ironlock.app.data.PrefsManager
import com.ironlock.app.data.TaskStatus
import com.ironlock.app.engine.ScheduleSeeder
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

class DeadlineMonitorWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val zone = ZoneId.of("Asia/Jakarta")
        val today = LocalDate.now(zone)
        val now = LocalTime.now(zone)
        val currentMinute = now.hour * 60 + now.minute

        val db = IronLockDatabase.getInstance(applicationContext)
        val dao = db.dao()
        val prefs = PrefsManager(applicationContext)

        ScheduleSeeder.ensureSeededForDate(dao, prefs, today)
        val tasks = dao.getTasksForDate(today.toString())

        var newlyMissedTitle: String? = null
        var newlyMissedId = -1L

        for (task in tasks) {
            if (task.status == TaskStatus.PENDING && currentMinute > task.endMinute) {
                dao.updateTask(task.copy(status = TaskStatus.MISSED))
                newlyMissedTitle = task.title
                newlyMissedId = task.id
            }
        }

        if (newlyMissedTitle != null) {
            prefs.isPunishmentActive = true
            prefs.missedReason = "Missed: $newlyMissedTitle"
            prefs.missedTaskId = newlyMissedId
            sendLockNotification(applicationContext, prefs.missedReason)
        }

        return Result.success()
    }

    companion object {
        const val CHANNEL_ID = "ironlock_alerts"

        fun sendLockNotification(context: Context, reason: String) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "IronLock Discipline Alerts",
                NotificationManager.IMPORTANCE_HIGH
            )
            nm.createNotificationChannel(channel)

            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pi = PendingIntent.getActivity(
                context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notif = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_lock)
                .setContentTitle("PUNISHMENT LOCK ACTIVE")
                .setContentText("$reason — IG, TikTok & Games are blocked until recovery proof!")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build()

            nm.notify(1001, notif)
        }
    }
}
