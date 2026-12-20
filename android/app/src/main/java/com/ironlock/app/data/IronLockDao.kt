package com.ironlock.app.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface IronLockDao {
    @Query("SELECT * FROM schedule_tasks WHERE dateKey = :dateKey ORDER BY startMinute ASC")
    fun observeTasksForDate(dateKey: String): Flow<List<ScheduleTaskEntity>>

    @Query("SELECT * FROM schedule_tasks WHERE dateKey = :dateKey ORDER BY startMinute ASC")
    suspend fun getTasksForDate(dateKey: String): List<ScheduleTaskEntity>

    @Query("SELECT * FROM schedule_tasks WHERE id = :id LIMIT 1")
    suspend fun getTaskById(id: Long): ScheduleTaskEntity?

    @Query("SELECT COUNT(*) FROM schedule_tasks WHERE dateKey = :dateKey")
    suspend fun countTasksForDate(dateKey: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTasks(tasks: List<ScheduleTaskEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTask(task: ScheduleTaskEntity): Long

    @Update
    suspend fun updateTask(task: ScheduleTaskEntity)

    @Query("DELETE FROM schedule_tasks WHERE id = :id")
    suspend fun deleteTask(id: Long)

    @Query("SELECT * FROM meal_logs WHERE dateKey = :dateKey ORDER BY timestamp DESC")
    fun observeMealsForDate(dateKey: String): Flow<List<MealLogEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMeal(meal: MealLogEntity): Long

    @Query("DELETE FROM meal_logs WHERE id = :id")
    suspend fun deleteMeal(id: Long)

    @Query("SELECT * FROM blocked_apps ORDER BY isBlocked DESC, appName ASC")
    fun observeBlockedApps(): Flow<List<BlockedAppEntity>>

    @Query("SELECT packageName FROM blocked_apps WHERE isBlocked = 1")
    suspend fun getBlockedPackages(): List<String>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertBlockedAppsIgnore(apps: List<BlockedAppEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertBlockedApp(app: BlockedAppEntity)
}
