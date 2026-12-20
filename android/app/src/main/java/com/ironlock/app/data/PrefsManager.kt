package com.ironlock.app.data

import android.content.Context
import android.content.SharedPreferences

class PrefsManager(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("ironlock_prefs", Context.MODE_PRIVATE)

    var geminiApiKey: String
        get() = prefs.getString("gemini_api_key", "") ?: ""
        set(value) = prefs.edit().putString("gemini_api_key", value.trim()).apply()

    var dailyCalorieTarget: Int
        get() = prefs.getInt("daily_calorie_target", 2800)
        set(value) = prefs.edit().putInt("daily_calorie_target", value.coerceIn(1000, 6000)).apply()

    var isPunishmentActive: Boolean
        get() = prefs.getBoolean("is_punishment_active", false)
        set(value) = prefs.edit().putBoolean("is_punishment_active", value).apply()

    var missedReason: String
        get() = prefs.getString("missed_reason", "") ?: ""
        set(value) = prefs.edit().putString("missed_reason", value).apply()

    var missedTaskId: Long
        get() = prefs.getLong("missed_task_id", -1L)
        set(value) = prefs.edit().putLong("missed_task_id", value).apply()

    var cityName: String
        get() = prefs.getString("city_name", "Jakarta") ?: "Jakarta"
        set(value) = prefs.edit().putString("city_name", value).apply()

    var latitude: Double
        get() = java.lang.Double.longBitsToDouble(
            prefs.getLong("latitude_bits", java.lang.Double.doubleToRawLongBits(-6.2088))
        )
        set(value) = prefs.edit().putLong("latitude_bits", java.lang.Double.doubleToRawLongBits(value)).apply()

    var longitude: Double
        get() = java.lang.Double.longBitsToDouble(
            prefs.getLong("longitude_bits", java.lang.Double.doubleToRawLongBits(106.8456))
        )
        set(value) = prefs.edit().putLong("longitude_bits", java.lang.Double.doubleToRawLongBits(value)).apply()
}
