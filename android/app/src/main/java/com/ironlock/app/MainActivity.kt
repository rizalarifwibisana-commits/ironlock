package com.ironlock.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.ironlock.app.blocker.AppBlockerAccessibilityService
import com.ironlock.app.data.*
import com.ironlock.app.engine.PrayerTimeCalculator
import com.ironlock.app.ui.CameraCaptureMode
import com.ironlock.app.ui.CameraProofOverlay
import com.ironlock.app.ui.IronLockViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val openRecovery = intent.getBooleanExtra("open_recovery_proof", false)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Color(0xFF4CAF50),
                    secondary = Color(0xFF03DAC6),
                    background = Color(0xFF0E1116),
                    surface = Color(0xFF171C24)
                )
            ) {
                IronLockRootScreen(openRecoveryOnStart = openRecovery)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun IronLockRootScreen(
    openRecoveryOnStart: Boolean,
    vm: IronLockViewModel = viewModel()
) {
    val context = LocalContext.current
    var selectedTab by remember { mutableIntStateOf(0) }

    val tasks by vm.todayTasks.collectAsState()
    val meals by vm.todayMeals.collectAsState()
    val blockedApps by vm.blockedApps.collectAsState()
    val isPunishmentActive by vm.isPunishmentActive.collectAsState()
    val missedReason by vm.missedReason.collectAsState()
    val calorieTarget by vm.calorieTarget.collectAsState()
    val cityName by vm.cityName.collectAsState()
    val apiKey by vm.apiKey.collectAsState()
    val statusMessage by vm.statusMessage.collectAsState()
    val isProcessing by vm.isProcessing.collectAsState()
    val cameraMode by vm.cameraMode.collectAsState()
    val selectedTask by vm.selectedTaskForProof.collectAsState()

    val snackbarHostState = remember { SnackbarHostState() }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            vm.closeCamera()
        }
    }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {}

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (openRecoveryOnStart) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED
            ) {
                vm.openRecoveryProof()
            } else {
                cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
            }
        }
    }

    LaunchedEffect(statusMessage) {
        statusMessage?.let {
            snackbarHostState.showSnackbar(it)
            vm.clearStatusMessage()
        }
    }

    fun launchCamera(action: () -> Unit) {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            action()
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    if (cameraMode != CameraCaptureMode.NONE) {
        val (title, subtitle) = when (cameraMode) {
            CameraCaptureMode.TASK_PROOF ->
                "Proof: ${selectedTask?.title ?: "Task"}" to (selectedTask?.proofHint ?: "Take a live photo")
            CameraCaptureMode.RECOVERY_PROOF ->
                "Punishment Recovery Proof" to "Snap live photo of completed missed task or 20 push-ups / study"
            CameraCaptureMode.MEAL_PHOTO ->
                "Snap Your Meal" to "AI will estimate calories & macros from your live photo"
            CameraCaptureMode.NONE -> "" to ""
        }
        CameraProofOverlay(
            title = title,
            subtitle = subtitle,
            onCaptured = { file -> vm.handleCapturedPhoto(file) },
            onCancel = { vm.closeCamera() }
        )
        return
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("IronLock", fontWeight = FontWeight.Bold)
                        Text(
                            text = if (isPunishmentActive) "LOCKED: IG/TikTok/Games Blocked" else "Active • ${vm.todayKey}",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (isPunishmentActive) Color(0xFFFF5252) else Color(0xFF81C784)
                        )
                    }
                },
                actions = {
                    if (isPunishmentActive) {
                        TextButton(onClick = { launchCamera { vm.openRecoveryProof() } }) {
                            Text("UNLOCK", color = Color(0xFFFF5252), fontWeight = FontWeight.Bold)
                        }
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.CalendarToday, contentDescription = null) },
                    label = { Text("Schedule") }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.Mosque, contentDescription = null) },
                    label = { Text("Sholat") }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Default.Restaurant, contentDescription = null) },
                    label = { Text("Calories") }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Default.Lock, contentDescription = null) },
                    label = { Text("Lock") }
                )
            }
        }
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when (selectedTab) {
                0 -> ScheduleTab(
                    tasks = tasks,
                    isPunishmentActive = isPunishmentActive,
                    missedReason = missedReason,
                    onVerifyClick = { task -> launchCamera { vm.openTaskProof(task) } },
                    onRecoveryClick = { launchCamera { vm.openRecoveryProof() } },
                    onCheckDeadlines = { vm.checkDeadlinesNow() },
                    onAddTask = { title, cat, sMin, eMin, hint ->
                        vm.addCustomTask(title, cat, sMin, eMin, hint)
                    }
                )
                1 -> SholatTab(
                    tasks = tasks.filter { it.category == TaskCategory.SHOLAT },
                    cityName = cityName,
                    onVerifyClick = { task -> launchCamera { vm.openTaskProof(task) } }
                )
                2 -> CaloriesTab(
                    meals = meals,
                    targetCalories = calorieTarget,
                    onSnapMeal = { launchCamera { vm.openMealCamera() } },
                    onAddManualMeal = { type, name, cal, p, c, f ->
                        vm.addManualMeal(type, name, cal, p, c, f)
                    },
                    onDeleteMeal = { id -> vm.deleteMeal(id) }
                )
                3 -> LockAndSettingsTab(
                    isPunishmentActive = isPunishmentActive,
                    missedReason = missedReason,
                    blockedApps = blockedApps,
                    apiKey = apiKey,
                    calorieTarget = calorieTarget,
                    cityName = cityName,
                    onToggleApp = { vm.toggleBlockedApp(it) },
                    onScanApps = { vm.scanInstalledApps() },
                    onSaveSettings = { key, cal, city -> vm.saveSettings(key, cal, city) },
                    onTestLock = { vm.triggerTestPunishment() },
                    onRecoveryClick = { launchCamera { vm.openRecoveryProof() } }
                )
            }

            if (isProcessing) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0x99000000)),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator()
                        Spacer(Modifier.height(12.dp))
                        Text("Verifying photo with AI...", color = Color.White)
                    }
                }
            }
        }
    }
}

@Composable
fun ScheduleTab(
    tasks: List<ScheduleTaskEntity>,
    isPunishmentActive: Boolean,
    missedReason: String,
    onVerifyClick: (ScheduleTaskEntity) -> Unit,
    onRecoveryClick: () -> Unit,
    onCheckDeadlines: () -> Unit,
    onAddTask: (String, TaskCategory, Int, Int, String) -> Unit
) {
    var showAddDialog by remember { mutableStateOf(false) }

    val verifiedCount = tasks.count { it.status == TaskStatus.VERIFIED }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = PaddingValues(vertical = 12.dp)
    ) {
        if (isPunishmentActive) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF3E1111))) {
                    Column(Modifier.padding(16.dp)) {
                        Text(
                            "PUNISHMENT ACTIVE — APPS BLOCKED",
                            color = Color(0xFFFF5252),
                            fontWeight = FontWeight.ExtraBold
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(missedReason, color = Color.White)
                        Spacer(Modifier.height(8.dp))
                        Button(
                            onClick = onRecoveryClick,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFF5252))
                        ) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("Submit Recovery Photo to Unlock")
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "Today's Progress: $verifiedCount / ${tasks.size}",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Row {
                    IconButton(onClick = onCheckDeadlines) {
                        Icon(Icons.Default.Refresh, contentDescription = "Check Deadlines")
                    }
                    FilledTonalButton(onClick = { showAddDialog = true }) {
                        Icon(Icons.Default.Add, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("Task")
                    }
                }
            }
        }

        items(tasks, key = { it.id }) { task ->
            val statusColor = when (task.status) {
                TaskStatus.VERIFIED -> Color(0xFF4CAF50)
                TaskStatus.MISSED -> Color(0xFFFF5252)
                TaskStatus.PENDING -> Color(0xFFFFB74D)
            }
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "${PrayerTimeCalculator.formatMinute(task.startMinute)} - ${PrayerTimeCalculator.formatMinute(task.endMinute)} • ${task.category.label}",
                            style = MaterialTheme.typography.labelSmall,
                            color = statusColor
                        )
                        Text(
                            task.title,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                        if (!task.aiFeedback.isNullOrBlank()) {
                            Text(
                                task.aiFeedback,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFFA5D6A7)
                            )
                        }
                    }
                    if (task.status != TaskStatus.VERIFIED) {
                        Button(onClick = { onVerifyClick(task) }) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Proof")
                        }
                    } else {
                        Icon(Icons.Default.CheckCircle, contentDescription = "Done", tint = Color(0xFF4CAF50))
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        var title by remember { mutableStateOf("") }
        var startHour by remember { mutableStateOf("21") }
        var endHour by remember { mutableStateOf("22") }
        var hint by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text("Add Scheduled Task") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title") })
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = startHour,
                            onValueChange = { startHour = it },
                            label = { Text("Start Hour (0-23)") },
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = endHour,
                            onValueChange = { endHour = it },
                            label = { Text("End Hour (0-23)") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    OutlinedTextField(value = hint, onValueChange = { hint = it }, label = { Text("Photo Proof Hint") })
                }
            },
            confirmButton = {
                Button(onClick = {
                    val s = (startHour.toIntOrNull() ?: 21).coerceIn(0, 23) * 60
                    val e = (endHour.toIntOrNull() ?: 22).coerceIn(0, 23) * 60
                    onAddTask(title, TaskCategory.OTHER, s, e, hint)
                    showAddDialog = false
                }) { Text("Add") }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
fun SholatTab(
    tasks: List<ScheduleTaskEntity>,
    cityName: String,
    onVerifyClick: (ScheduleTaskEntity) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF132A24))) {
                Column(Modifier.padding(16.dp)) {
                    Text(
                        "Jadwal Sholat (Kemenag RI • $cityName)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF80CBC4)
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Submit a live photo proof within each prayer window to avoid punishment lock.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
        items(tasks, key = { it.id }) { prayer ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(prayer.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(
                            "Adzan ${PrayerTimeCalculator.formatMinute(prayer.startMinute)} • Deadline ${PrayerTimeCalculator.formatMinute(prayer.endMinute)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFFB0BEC5)
                        )
                    }
                    if (prayer.status == TaskStatus.VERIFIED) {
                        Icon(Icons.Default.CheckCircle, contentDescription = "Verified", tint = Color(0xFF4CAF50))
                    } else {
                        Button(onClick = { onVerifyClick(prayer) }) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Verify")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CaloriesTab(
    meals: List<MealLogEntity>,
    targetCalories: Int,
    onSnapMeal: () -> Unit,
    onAddManualMeal: (String, String, Int, Int, Int, Int) -> Unit,
    onDeleteMeal: (Long) -> Unit
) {
    var showManualDialog by remember { mutableStateOf(false) }

    val totalCal = meals.sumOf { it.calories }
    val totalP = meals.sumOf { it.proteinG }
    val totalC = meals.sumOf { it.carbsG }
    val totalF = meals.sumOf { it.fatG }
    val progress = (totalCal.toFloat() / targetCalories.coerceAtLeast(1)).coerceIn(0f, 1f)

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card {
                Column(Modifier.padding(16.dp)) {
                    Text("Daily Nutrition & Calories", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    LinearProgressIndicator(
                        progress = { progress },
                        modifier = Modifier.fillMaxWidth().height(10.dp)
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "$totalCal / $targetCalories kcal",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        "Protein: ${totalP}g  •  Carbs: ${totalC}g  •  Fat: ${totalF}g",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFB0BEC5)
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = onSnapMeal, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Snap Meal (AI)")
                        }
                        OutlinedButton(onClick = { showManualDialog = true }) {
                            Text("+ Manual")
                        }
                    }
                }
            }
        }

        items(meals, key = { it.id }) { meal ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("${meal.mealType} • ${meal.name}", fontWeight = FontWeight.Bold)
                        Text(
                            "${meal.calories} kcal (P ${meal.proteinG}g / C ${meal.carbsG}g / F ${meal.fatG}g)",
                            style = MaterialTheme.typography.bodySmall
                        )
                        if (!meal.aiNotes.isNullOrBlank()) {
                            Text(meal.aiNotes, style = MaterialTheme.typography.labelSmall, color = Color(0xFF90CAF9))
                        }
                    }
                    IconButton(onClick = { onDeleteMeal(meal.id) }) {
                        Icon(Icons.Default.Delete, contentDescription = "Delete")
                    }
                }
            }
        }
    }

    if (showManualDialog) {
        var name by remember { mutableStateOf("") }
        var cal by remember { mutableStateOf("600") }
        var protein by remember { mutableStateOf("35") }
        var carbs by remember { mutableStateOf("65") }
        var fat by remember { mutableStateOf("18") }
        AlertDialog(
            onDismissRequest = { showManualDialog = false },
            title = { Text("Log Meal Manually") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Meal Name") })
                    OutlinedTextField(value = cal, onValueChange = { cal = it }, label = { Text("Calories (kcal)") })
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedTextField(value = protein, onValueChange = { protein = it }, label = { Text("P(g)") }, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = carbs, onValueChange = { carbs = it }, label = { Text("C(g)") }, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = fat, onValueChange = { fat = it }, label = { Text("F(g)") }, modifier = Modifier.weight(1f))
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onAddManualMeal(
                        "Meal",
                        name,
                        cal.toIntOrNull() ?: 500,
                        protein.toIntOrNull() ?: 25,
                        carbs.toIntOrNull() ?: 50,
                        fat.toIntOrNull() ?: 15
                    )
                    showManualDialog = false
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showManualDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
fun LockAndSettingsTab(
    isPunishmentActive: Boolean,
    missedReason: String,
    blockedApps: List<BlockedAppEntity>,
    apiKey: String,
    calorieTarget: Int,
    cityName: String,
    onToggleApp: (BlockedAppEntity) -> Unit,
    onScanApps: () -> Unit,
    onSaveSettings: (String, Int, com.ironlock.app.engine.CityPreset) -> Unit,
    onTestLock: () -> Unit,
    onRecoveryClick: () -> Unit
) {
    val context = LocalContext.current
    val accessibilityEnabled = remember(isPunishmentActive) { isAccessibilityEnabled(context) }

    var keyInput by remember(apiKey) { mutableStateOf(apiKey) }
    var calInput by remember(calorieTarget) { mutableStateOf(calorieTarget.toString()) }
    var selectedCity by remember(cityName) {
        mutableStateOf(PrayerTimeCalculator.cities.find { it.name == cityName } ?: PrayerTimeCalculator.cities.first())
    }
    var cityMenuExpanded by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (isPunishmentActive) Color(0xFF3E1111) else Color(0xFF122819)
                )
            ) {
                Column(Modifier.padding(16.dp)) {
                    Text(
                        text = if (isPunishmentActive) "STATUS: LOCKED ($missedReason)" else "STATUS: DISCIPLINE CLEAR",
                        fontWeight = FontWeight.Bold,
                        color = if (isPunishmentActive) Color(0xFFFF5252) else Color(0xFF81C784)
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (isPunishmentActive) {
                            Button(onClick = onRecoveryClick) { Text("Unlock w/ Photo") }
                        } else {
                            OutlinedButton(onClick = onTestLock) { Text("Test Punishment Lock") }
                        }
                        OutlinedButton(onClick = {
                            context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                        }) {
                            Text(if (accessibilityEnabled) "Blocker Active ✓" else "Enable Blocker Service")
                        }
                    }
                }
            }
        }

        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Settings (AI & Goals)", fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = keyInput,
                        onValueChange = { keyInput = it },
                        label = { Text("Gemini API Key (for AI Proof & Calories)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = calInput,
                        onValueChange = { calInput = it },
                        label = { Text("Daily Calorie Target (kcal)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Box {
                        OutlinedButton(onClick = { cityMenuExpanded = true }) {
                            Text("Prayer City: ${selectedCity.name}")
                        }
                        DropdownMenu(expanded = cityMenuExpanded, onDismissRequest = { cityMenuExpanded = false }) {
                            PrayerTimeCalculator.cities.forEach { city ->
                                DropdownMenuItem(
                                    text = { Text(city.name) },
                                    onClick = {
                                        selectedCity = city
                                        cityMenuExpanded = false
                                    }
                                )
                            }
                        }
                    }
                    Button(onClick = {
                        onSaveSettings(keyInput, calInput.toIntOrNull() ?: 2800, selectedCity)
                    }) {
                        Text("Save Settings")
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Blocked Apps During Punishment", fontWeight = FontWeight.Bold)
                TextButton(onClick = onScanApps) { Text("Scan Installed Apps") }
            }
        }

        items(blockedApps, key = { it.packageName }) { app ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(app.appName, fontWeight = FontWeight.Medium)
                        Text(app.packageName, style = MaterialTheme.typography.labelSmall, color = Color.Gray)
                    }
                    Switch(checked = app.isBlocked, onCheckedChange = { onToggleApp(app) })
                }
            }
        }
    }
}

private fun isAccessibilityEnabled(context: Context): Boolean {
    val expected = "${context.packageName}/${AppBlockerAccessibilityService::class.java.name}"
    val enabled = Settings.Secure.getString(
        context.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
    ) ?: return false
    return enabled.contains(expected)
}
