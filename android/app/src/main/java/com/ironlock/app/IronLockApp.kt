package com.ironlock.app

import android.app.Application
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.ironlock.app.blocker.DeadlineMonitorWorker
import java.util.concurrent.TimeUnit

class IronLockApp : Application() {
    override fun onCreate() {
        super.onCreate()
        val req = PeriodicWorkRequestBuilder<DeadlineMonitorWorker>(15, TimeUnit.MINUTES).build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "ironlock_deadline_monitor",
            ExistingPeriodicWorkPolicy.KEEP,
            req
        )
    }
}
