package com.ironlock.app.engine

import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

data class VerificationResult(
    val verified: Boolean,
    val reason: String
)

data class MealEstimate(
    val mealName: String,
    val calories: Int,
    val proteinG: Int,
    val carbsG: Int,
    val fatG: Int,
    val notes: String
)

object GeminiVisionVerifier {
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    suspend fun verifyTaskProof(
        apiKey: String,
        taskTitle: String,
        proofHint: String,
        imageFile: File
    ): VerificationResult = withContext(Dispatchers.IO) {
        if (apiKey.isBlank()) {
            return@withContext VerificationResult(
                verified = true,
                reason = "Offline live-camera proof recorded (set Gemini API Key in Settings for AI content check)."
            )
        }

        val prompt = """
            You are a strict discipline verifier. The user claims they completed: "$taskTitle".
            Expected visual proof: "$proofHint".
            Inspect this live camera photo and respond ONLY with valid JSON:
            {"verified": true/false, "reason": "short 1-sentence explanation"}
            Reject pitch-black/blank/obviously unrelated photos. Be fair for real-world photos.
        """.trimIndent()

        runCatching {
            val text = callGeminiVision(apiKey, prompt, imageFile)
            val json = extractJson(text)
            VerificationResult(
                verified = json.optBoolean("verified", false),
                reason = json.optString("reason", "AI verification completed.")
            )
        }.getOrElse { err ->
            VerificationResult(
                verified = true,
                reason = "Live-camera proof saved (AI offline fallback: ${err.message?.take(60)})"
            )
        }
    }

    suspend fun analyzeMealPhoto(
        apiKey: String,
        imageFile: File
    ): MealEstimate = withContext(Dispatchers.IO) {
        if (apiKey.isBlank()) {
            return@withContext MealEstimate(
                mealName = "Meal (Photo Logged)",
                calories = 550,
                proteinG = 30,
                carbsG = 60,
                fatG = 18,
                notes = "Set Gemini API Key in Settings for automatic AI calorie estimation."
            )
        }

        val prompt = """
            Estimate the meal and nutrition in this photo (Indonesian or international food).
            Respond ONLY with valid JSON:
            {"mealName": "short name", "calories": 550, "proteinG": 30, "carbsG": 60, "fatG": 18, "notes": "1-sentence portion estimate"}
        """.trimIndent()

        runCatching {
            val text = callGeminiVision(apiKey, prompt, imageFile)
            val json = extractJson(text)
            MealEstimate(
                mealName = json.optString("mealName", "Logged Meal"),
                calories = json.optInt("calories", 500).coerceIn(50, 3000),
                proteinG = json.optInt("proteinG", 25).coerceIn(0, 300),
                carbsG = json.optInt("carbsG", 55).coerceIn(0, 500),
                fatG = json.optInt("fatG", 15).coerceIn(0, 200),
                notes = json.optString("notes", "AI estimated from photo.")
            )
        }.getOrElse { err ->
            MealEstimate(
                mealName = "Meal (Manual Edit)",
                calories = 500,
                proteinG = 25,
                carbsG = 55,
                fatG = 15,
                notes = "AI offline fallback (${err.message?.take(50)}); adjust numbers if needed."
            )
        }
    }

    private fun callGeminiVision(apiKey: String, prompt: String, imageFile: File): String {
        val bytes = imageFile.readBytes()
        val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)

        val inlineData = JSONObject()
            .put("mime_type", "image/jpeg")
            .put("data", b64)

        val parts = JSONArray()
            .put(JSONObject().put("text", prompt))
            .put(JSONObject().put("inline_data", inlineData))

        val bodyJson = JSONObject()
            .put("contents", JSONArray().put(JSONObject().put("parts", parts)))

        val req = Request.Builder()
            .url("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$apiKey")
            .post(bodyJson.toString().toRequestBody("application/json".toMediaType()))
            .build()

        client.newCall(req).execute().use { resp ->
            val raw = resp.body?.string() ?: error("Empty response")
            if (!resp.isSuccessful) error("HTTP ${resp.code}")
            val root = JSONObject(raw)
            return root.getJSONArray("candidates")
                .getJSONObject(0)
                .getJSONObject("content")
                .getJSONArray("parts")
                .getJSONObject(0)
                .getString("text")
        }
    }

    private fun extractJson(text: String): JSONObject {
        val start = text.indexOf('{')
        val end = text.lastIndexOf('}')
        if (start >= 0 && end > start) {
            return JSONObject(text.substring(start, end + 1))
        }
        error("No JSON in response")
    }
}
