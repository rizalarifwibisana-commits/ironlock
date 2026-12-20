package com.ironlock.app.ui

import android.app.Application
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.ironlock.app.data.*
import com.ironlock.app.engine.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

enum class CameraCaptureMode {
    NONE,
    TASK_PROOF,
    RECOVERY_PROOF,
    MEAL_PHOTO
}

class IronLockViewModel(app: Application) : AndroidViewModel(app) {
    private val db = IronLockDatabase.getInstance(app)
    private val dao = db.dao()
    val prefs = PrefsManager(app)

    private val zone = ZoneId.of("Asia/Jakarta")
    val todayKey: String get() = LocalDate.now(zone).toString()

    val todayTasks: StateFlow<List<ScheduleTaskEntity>> =
        dao.observeTasksForDate(todayKey)
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val todayMeals: StateFlow<List<MealLogEntity>> =
        dao.observeMealsForDate(todayKey)
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val blockedApps: StateFlow<List<BlockedAppEntity>> =
        dao.observeBlockedApps()
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _isPunishmentActive = MutableStateFlow(prefs.isPunishmentActive)
    val isPunishmentActive: StateFlow<Boolean> = _isPunishmentActive.asStateFlow()

    private val _missedReason = MutableStateFlow(prefs.missedReason)
    val missedReason: StateFlow<String> = _missedReason.asStateFlow()

    private val _calorieTarget = MutableStateFlow(prefs.dailyCalorieTarget)
    val calorieTarget: StateFlow<Int> = _calorieTarget.asStateFlow()

    private val _cityName = MutableStateFlow(prefs.cityName)
    val cityName: StateFlow<String> = _cityName.asStateFlow()

    private val _apiKey = MutableStateFlow(prefs.geminiApiKey)
    val apiKey: StateFlow<String> = _apiKey.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    private val _isProcessing = MutableStateFlow(false)
    val isProcessing: StateFlow<Boolean> = _isProcessing.asStateFlow()

    private val _cameraMode = MutableStateFlow(CameraCaptureMode.NONE)
    val cameraMode: StateFlow<CameraCaptureMode> = _cameraMode.asStateFlow()

    private val _selectedTaskForProof = MutableStateFlow<ScheduleTaskEntity?>(null)
    val selectedTaskForProof: StateFlow<ScheduleTaskEntity?> = _selectedTaskForProof.asStateFlow()

    init {
        viewModelScope.launch {
            ScheduleSeeder.ensureSeededForDate(dao, prefs, LocalDate.now(zone))
            checkDeadlinesNow()
        }
    }

    fun clearStatusMessage() {
        _statusMessage.value = null
    }

    fun openTaskProof(task: ScheduleTaskEntity) {
        _selectedTaskForProof.value = task
        _cameraMode.value = CameraCaptureMode.TASK_PROOF
    }

    fun openRecoveryProof() {
        _selectedTaskForProof.value = null
        _cameraMode.value = CameraCaptureMode.RECOVERY_PROOF
    }

    fun openMealCamera() {
        _selectedTaskForProof.value = null
        _cameraMode.value = CameraCaptureMode.MEAL_PHOTO
    }

    fun closeCamera() {
        _cameraMode.value = CameraCaptureMode.NONE
        _selectedTaskForProof.value = null
    }

    fun handleCapturedPhoto(file: File) {
        val mode = _cameraMode.value
        val task = _selectedTaskForProof.value
        closeCamera()

        viewModelScope.launch {
            _isProcessing.value = true
            try {
                when (mode) {
                    CameraCaptureMode.TASK_PROOF -> {
                        if (task != null) {
                            val res = GeminiVisionVerifier.verifyTaskProof(
                                apiKey = prefs.geminiApiKey,
                                taskTitle = task.title,
                                proofHint = task.proofHint,
                                imageFile = file
                            )
                            if (res.verified) {
                                dao.updateTask(
                                    task.copy(
                                        status = TaskStatus.VERIFIED,
                                        proofPhotoPath = file.absolutePath,
                                        aiFeedback = res.reason
                                    )
                                )
                                // If this was the missed task or all missed tasks are resolved, unlock
                                refreshPunishmentAfterVerification(task.id)
                                _statusMessage.value = "Verified: ${res.reason}"
                            } else {
                                _statusMessage.value = "Rejected: ${res.reason}"
                            }
                        }
                    }

                    CameraCaptureMode.RECOVERY_PROOF -> {
                        val res = GeminiVisionVerifier.verifyTaskProof(
                            apiKey = prefs.geminiApiKey,
                            taskTitle = "Punishment Recovery (20 Push-ups / Study / Missed Task)",
                            proofHint = "Clear live photo of workout, study desk, or completed missed task",
                            imageFile = file
                        )
                        if (res.verified) {
                            unlockPunishment("Unlocked via recovery proof: ${res.reason}")
                        } else {
                            _statusMessage.value = "Recovery rejected: ${res.reason}"
                        }
                    }

                    CameraCaptureMode.MEAL_PHOTO -> {
                        val est = GeminiVisionVerifier.analyzeMealPhoto(prefs.geminiApiKey, file)
                        dao.insertMeal(
                            MealLogEntity(
                                dateKey = todayKey,
                                mealType = guessMealType(),
                                name = est.mealName,
                                calories = est.calories,
                                proteinG = est.proteinG,
                                carbsG = est.carbsG,
                                fatG = est.fatG,
                                photoPath = file.absolutePath,
                                aiNotes = est.notes
                            )
                        )
                        _statusMessage.value = "Logged ${est.mealName} (~${est.calories} kcal)"
                    }

                    CameraCaptureMode.NONE -> Unit
                }
            } finally {
                _isProcessing.value = false
            }
        }
    }

    private suspend fun refreshPunishmentAfterVerification(verifiedTaskId: Long) {
        val tasks = dao.getTasksForDate(todayKey)
        val stillMissed = tasks.any { it.status == TaskStatus.MISSED }
        if (!stillMissed || prefs.missedTaskId == verifiedTaskId) {
            prefs.isPunishmentActive = false
            prefs.missedReason = ""
            prefs.missedTaskId = -1L
            _isPunishmentActive.value = false
            _missedReason.value = ""
        }
    }

    private fun unlockPunishment(message: String) {
        prefs.isPunishmentActive = false
        prefs.missedReason = ""
        prefs.missedTaskId = -1L
        _isPunishmentActive.value = false
        _missedReason.value = ""
        _statusMessage.value = message
    }

    fun checkDeadlinesNow() {
        viewModelScope.launch {
            val now = LocalTime.now(zone)
            val currentMin = now.hour * 60 + now.minute
            val tasks = dao.getTasksForDate(todayKey)
            var missedTitle: String? = null
            var missedId = -1L

            for (t in tasks) {
                if (t.status == TaskStatus.PENDING && currentMin > t.endMinute) {
                    dao.updateTask(t.copy(status = TaskStatus.MISSED))
                    missedTitle = t.title
                    missedId = t.id
                }
            }
            if (missedTitle != null) {
                prefs.isPunishmentActive = true
                prefs.missedReason = "Missed: $missedTitle"
                prefs.missedTaskId = missedId
                _isPunishmentActive.value = true
                _missedReason.value = prefs.missedReason
            }
        }
    }

    fun triggerTestPunishment() {
        prefs.isPunishmentActive = true
        prefs.missedReason = "Manual / Test Lockout — submit recovery proof to unlock"
        _isPunishmentActive.value = true
        _missedReason.value = prefs.missedReason
        _statusMessage.value = "Punishment Lock ACTIVATED. IG, TikTok & games are now blocked."
    }

    fun addCustomTask(title: String, category: TaskCategory, startMin: Int, endMin: Int, hint: String) {
        if (title.isBlank()) return
        viewModelScope.launch {
            dao.insertTask(
                ScheduleTaskEntity(
                    dateKey = todayKey,
                    title = title.trim(),
                    category = category,
                    startMinute = startMin,
                    endMinute = endMin.coerceAtLeast(startMin + 15),
                    proofHint = hint.ifBlank { "Live photo proof of completing $title" }
                )
            )
        }
    }

    fun addManualMeal(mealType: String, name: String, calories: Int, protein: Int, carbs: Int, fat: Int) {
        if (name.isBlank() || calories <= 0) return
        viewModelScope.launch {
            dao.insertMeal(
                MealLogEntity(
                    dateKey = todayKey,
                    mealType = mealType,
                    name = name.trim(),
                    calories = calories,
                    proteinG = protein,
                    carbsG = carbs,
                    fatG = fat,
                    aiNotes = "Manual entry"
                )
            )
        }
    }

    fun deleteMeal(id: Long) {
        viewModelScope.launch { dao.deleteMeal(id) }
    }

    fun toggleBlockedApp(app: BlockedAppEntity) {
        viewModelScope.launch {
            dao.upsertBlockedApp(app.copy(isBlocked = !app.isBlocked))
        }
    }

    fun scanInstalledApps() {
        viewModelScope.launch {
            val pm = getApplication<Application>().packageManager
            val myPkg = getApplication<Application>().packageName
            val installed = withContext(Dispatchers.IO) {
                pm.getInstalledApplications(PackageManager.GET_META_DATA)
                    .filter { (it.flags and ApplicationInfo.FLAG_SYSTEM) == 0 && it.packageName != myPkg }
                    .map {
                        BlockedAppEntity(
                            packageName = it.packageName,
                            appName = pm.getApplicationLabel(it).toString(),
                            isBlocked = false
                        )
                    }
            }
            dao.insertBlockedAppsIgnore(installed)
            _statusMessage.value = "Loaded ${installed.size} installed apps."
        }
    }

    fun saveSettings(newApiKey: String, newCalorieTarget: Int, city: CityPreset) {
        prefs.geminiApiKey = newApiKey
        prefs.dailyCalorieTarget = newCalorieTarget
        prefs.cityName = city.name
        prefs.latitude = city.lat
        prefs.longitude = city.lon
        _apiKey.value = prefs.geminiApiKey
        _calorieTarget.value = prefs.dailyCalorieTarget
        _cityName.value = prefs.cityName
        _statusMessage.value = "Settings saved (${city.name}, ${prefs.dailyCalorieTarget} kcal)."
    }

    private fun guessMealType(): String {
        val h = LocalTime.now(zone).hour
        return when {
            h < 10 -> "Breakfast"
            h < 15 -> "Lunch"
            h < 18 -> "Snack"
            else -> "Dinner"
        }
    }
}
