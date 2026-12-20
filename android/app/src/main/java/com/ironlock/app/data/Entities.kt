package com.ironlock.app.data

import androidx.room.Entity
import androidx.room.PrimaryKey

enum class TaskCategory(val label: String) {
    IRONMAN("IRONMAN"),
    LANGUAGE("Language"),
    SHOLAT("Sholat"),
    TRADING("Trading"),
    STARTUP("Startup"),
    SLEEP("Sleep"),
    OTHER("Other")
}

enum class TaskStatus {
    PENDING,
    VERIFIED,
    MISSED
}

@Entity(tableName = "schedule_tasks")
data class ScheduleTaskEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateKey: String,
    val title: String,
    val category: TaskCategory,
    val startMinute: Int,
    val endMinute: Int,
    val proofHint: String,
    val status: TaskStatus = TaskStatus.PENDING,
    val proofPhotoPath: String? = null,
    val aiFeedback: String? = null
)

@Entity(tableName = "meal_logs")
data class MealLogEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateKey: String,
    val mealType: String,
    val name: String,
    val calories: Int,
    val proteinG: Int,
    val carbsG: Int,
    val fatG: Int,
    val photoPath: String? = null,
    val aiNotes: String? = null,
    val timestamp: Long = System.currentTimeMillis()
)

@Entity(tableName = "blocked_apps")
data class BlockedAppEntity(
    @PrimaryKey val packageName: String,
    val appName: String,
    val isBlocked: Boolean = true
)
