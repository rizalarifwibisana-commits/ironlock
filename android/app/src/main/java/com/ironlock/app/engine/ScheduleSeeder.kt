package com.ironlock.app.engine

import com.ironlock.app.data.BlockedAppEntity
import com.ironlock.app.data.IronLockDao
import com.ironlock.app.data.PrefsManager
import com.ironlock.app.data.ScheduleTaskEntity
import com.ironlock.app.data.TaskCategory
import java.time.DayOfWeek
import java.time.LocalDate

object ScheduleSeeder {
    suspend fun ensureSeededForDate(dao: IronLockDao, prefs: PrefsManager, date: LocalDate) {
        val dateKey = date.toString()
        if (dao.countTasksForDate(dateKey) == 0) {
            val prayers = PrayerTimeCalculator.calculate(date, prefs.latitude, prefs.longitude)
            val langTitle = when (date.dayOfWeek) {
                DayOfWeek.MONDAY -> "Study: IELTS (English)"
                DayOfWeek.TUESDAY -> "Study: TOPIK (Korean)"
                DayOfWeek.WEDNESDAY -> "Study: JLPT (Japanese)"
                DayOfWeek.THURSDAY -> "Study: HSK (Mandarin)"
                DayOfWeek.FRIDAY -> "Study: Arabic (MSA)"
                DayOfWeek.SATURDAY -> "Study: Spanish (DELE)"
                DayOfWeek.SUNDAY -> "Study: German (Goethe)"
            }

            val tasks = listOf(
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Sholat Subuh",
                    category = TaskCategory.SHOLAT,
                    startMinute = prayers.subuhMinute,
                    endMinute = (prayers.subuhMinute + 55).coerceAtMost(330),
                    proofHint = "Photo of sajadah / prayer mat after Subuh"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "IRONMAN: Run (1h)",
                    category = TaskCategory.IRONMAN,
                    startMinute = 5 * 60 + 30,
                    endMinute = 6 * 60 + 30,
                    proofHint = "Photo of running shoes, watch/Strava, or outdoor track"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "IRONMAN: Bike (1h)",
                    category = TaskCategory.IRONMAN,
                    startMinute = 6 * 60 + 45,
                    endMinute = 7 * 60 + 45,
                    proofHint = "Photo of bike, helmet, or cycling computer"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = langTitle,
                    category = TaskCategory.LANGUAGE,
                    startMinute = 9 * 60,
                    endMinute = 12 * 60,
                    proofHint = "Photo of study notes, textbook, or flashcards"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Sholat Dzuhur",
                    category = TaskCategory.SHOLAT,
                    startMinute = prayers.dzuhurMinute,
                    endMinute = prayers.asharMinute - 10,
                    proofHint = "Photo of sajadah / mosque / prayer space"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Learn: Economics & Trading",
                    category = TaskCategory.TRADING,
                    startMinute = 13 * 60,
                    endMinute = 14 * 60 + 30,
                    proofHint = "Photo of trading chart, macro notes, or journal"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Sholat Ashar",
                    category = TaskCategory.SHOLAT,
                    startMinute = prayers.asharMinute,
                    endMinute = prayers.maghribMinute - 10,
                    proofHint = "Photo of sajadah / prayer space"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "IRONMAN: Gym & Strength (1h)",
                    category = TaskCategory.IRONMAN,
                    startMinute = 15 * 60 + 30,
                    endMinute = 16 * 60 + 30,
                    proofHint = "Photo at the gym / weights / workout mat"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "IRONMAN: Swim (1h)",
                    category = TaskCategory.IRONMAN,
                    startMinute = 17 * 60,
                    endMinute = 18 * 60,
                    proofHint = "Photo of swimming pool, goggles, or swim cap"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Sholat Maghrib",
                    category = TaskCategory.SHOLAT,
                    startMinute = prayers.maghribMinute,
                    endMinute = prayers.isyaMinute - 10,
                    proofHint = "Photo of sajadah / prayer space"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Startup: Build & Ship",
                    category = TaskCategory.STARTUP,
                    startMinute = 19 * 60,
                    endMinute = 21 * 60,
                    proofHint = "Photo of laptop / code / product work"
                ),
                ScheduleTaskEntity(
                    dateKey = dateKey,
                    title = "Sholat Isya",
                    category = TaskCategory.SHOLAT,
                    startMinute = prayers.isyaMinute,
                    endMinute = 22 * 60,
                    proofHint = "Photo of sajadah / prayer space"
                )
            )
            dao.insertTasks(tasks)
        }

        val defaultBlocked = listOf(
            BlockedAppEntity("com.instagram.android", "Instagram", true),
            BlockedAppEntity("com.zhiliaoapp.musically", "TikTok", true),
            BlockedAppEntity("com.ss.android.ugc.trill", "TikTok (Asia)", true),
            BlockedAppEntity("com.mobile.legends", "Mobile Legends", true),
            BlockedAppEntity("com.tencent.ig", "PUBG Mobile", true),
            BlockedAppEntity("com.dts.freefireth", "Free Fire", true),
            BlockedAppEntity("com.miHoYo.GenshinImpact", "Genshin Impact", true),
            BlockedAppEntity("com.google.android.youtube", "YouTube", false),
            BlockedAppEntity("com.twitter.android", "X (Twitter)", false)
        )
        dao.insertBlockedAppsIgnore(defaultBlocked)
    }
}
