package com.ironlock.app.blocker

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import com.ironlock.app.data.IronLockDatabase
import com.ironlock.app.data.PrefsManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class AppBlockerAccessibilityService : AccessibilityService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var lastBlockedLaunchMs = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return

        val prefs = PrefsManager(this)
        if (!prefs.isPunishmentActive) return

        scope.launch {
            val blocked = IronLockDatabase.getInstance(this@AppBlockerAccessibilityService)
                .dao()
                .getBlockedPackages()

            if (blocked.contains(pkg)) {
                val now = System.currentTimeMillis()
                if (now - lastBlockedLaunchMs > 800L) {
                    lastBlockedLaunchMs = now
                    val intent = Intent(this@AppBlockerAccessibilityService, LockScreenActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        putExtra("blocked_pkg", pkg)
                    }
                    startActivity(intent)
                }
            }
        }
    }

    override fun onInterrupt() {}

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
