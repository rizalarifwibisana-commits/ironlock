export interface VerificationResult {
  verified: boolean;
  reason: string;
}

export interface MealEstimate {
  mealName: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  notes: string;
}

async function callGemini(apiKey: string, prompt: string, base64Jpeg: string): Promise<string> {
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: 'image/jpeg', data: base64Jpeg } },
            ],
          },
        ],
      }),
    }
  );
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

function parseJsonBlock(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return JSON.parse(text.slice(start, end + 1));
  }
  throw new Error('Invalid JSON response');
}

export async function verifyTaskPhoto(
  apiKey: string,
  taskTitle: string,
  proofHint: string,
  base64Jpeg: string
): Promise<VerificationResult> {
  if (!apiKey.trim()) {
    return {
      verified: true,
      reason: 'Live-camera proof captured (add Gemini API Key in Lock & Rules for AI content check).',
    };
  }
  const prompt = `You are a strict discipline verifier. The user claims they completed "${taskTitle}". Expected visual proof: "${proofHint}". Inspect this live camera photo and respond ONLY with valid JSON: {"verified": true/false, "reason": "short 1-sentence explanation"}. Reject blank/pitch-black/obviously unrelated photos.`;
  try {
    const raw = await callGemini(apiKey.trim(), prompt, base64Jpeg);
    const parsed = parseJsonBlock(raw);
    return {
      verified: Boolean(parsed.verified),
      reason: String(parsed.reason || 'AI verification completed.'),
    };
  } catch (err) {
    return {
      verified: true,
      reason: `Live-camera proof saved (AI fallback: ${err instanceof Error ? err.message : 'offline'})`,
    };
  }
}

export async function estimateMealFromPhoto(
  apiKey: string,
  base64Jpeg: string
): Promise<MealEstimate> {
  if (!apiKey.trim()) {
    return {
      mealName: 'Meal (Live Photo)',
      calories: 550,
      proteinG: 30,
      carbsG: 60,
      fatG: 18,
      notes: 'Add Gemini API Key in Lock & Rules for automatic AI calorie estimation.',
    };
  }
  const prompt = `Estimate the meal and nutrition in this photo (Indonesian or international food). Respond ONLY with valid JSON: {"mealName": "short name", "calories": 550, "proteinG": 30, "carbsG": 60, "fatG": 18, "notes": "1-sentence portion estimate"}`;
  try {
    const raw = await callGemini(apiKey.trim(), prompt, base64Jpeg);
    const p = parseJsonBlock(raw);
    return {
      mealName: String(p.mealName || 'Logged Meal'),
      calories: Math.max(50, Math.min(3000, Number(p.calories) || 500)),
      proteinG: Math.max(0, Math.min(300, Number(p.proteinG) || 25)),
      carbsG: Math.max(0, Math.min(500, Number(p.carbsG) || 55)),
      fatG: Math.max(0, Math.min(200, Number(p.fatG) || 15)),
      notes: String(p.notes || 'Estimated from live photo.'),
    };
  } catch {
    return {
      mealName: 'Meal (Manual Check)',
      calories: 500,
      proteinG: 25,
      carbsG: 55,
      fatG: 15,
      notes: 'AI unavailable; default estimate used.',
    };
  }
}
