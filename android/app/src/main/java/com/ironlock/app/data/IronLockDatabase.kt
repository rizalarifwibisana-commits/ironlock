package com.ironlock.app.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters

class Converters {
    @TypeConverter
    fun fromCategory(value: TaskCategory): String = value.name

    @TypeConverter
    fun toCategory(value: String): TaskCategory = TaskCategory.valueOf(value)

    @TypeConverter
    fun fromStatus(value: TaskStatus): String = value.name

    @TypeConverter
    fun toStatus(value: String): TaskStatus = TaskStatus.valueOf(value)
}

@Database(
    entities = [ScheduleTaskEntity::class, MealLogEntity::class, BlockedAppEntity::class],
    version = 1,
    exportSchema = false
)
@TypeConverters(Converters::class)
abstract class IronLockDatabase : RoomDatabase() {
    abstract fun dao(): IronLockDao

    companion object {
        @Volatile
        private var INSTANCE: IronLockDatabase? = null

        fun getInstance(context: Context): IronLockDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    IronLockDatabase::class.java,
                    "ironlock.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
