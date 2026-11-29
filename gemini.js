'use strict';

/**
 * gemini.js — Google Gemini AI Integration for Maintenance Analysis
 *
 * Uses the official @google/genai SDK to categorize a maintenance issue,
 * assign a priority level, explain why, suggest an action, and flag safety concerns.
 * If Gemini is unavailable or returns invalid data, it falls back safely.
 */

const { GoogleGenAI, Type } = require('@google/genai');

// Allowed values used to strictly validate every AI response
const ALLOWED_CATEGORIES = [
  'Electrical',
  'Plumbing',
  'Furniture',
  'Network',
  'HVAC',
  'Other'
];

const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

/**
 * createFallbackAnalysis
 * Returned whenever Gemini cannot be reached, the API key is missing,
 * or the AI response is malformed. Ensures the user's request is never lost.
 */
function createFallbackAnalysis(reason) {
  return {
    category: 'Other',
    priority: 'Medium',
    severity_reason: reason || 'AI analysis is currently unavailable. Assigned Medium for manual review.',
    suggested_action: 'Management should review this request manually and assign the appropriate technician.',
    safety_warning: 'AI unavailable — perform a manual safety check before inspecting.',
    ai_available: false
  };
}

/**
 * validateAiResult
 * Checks that the JSON returned by Gemini contains valid allowed values.
 * Never trusts AI-generated category or priority without checking them.
 */
function validateAiResult(rawResult) {
  if (!rawResult || typeof rawResult !== 'object') {
    return null;
  }

  const category = ALLOWED_CATEGORIES.includes(rawResult.category)
    ? rawResult.category
    : null;

  const priority = ALLOWED_PRIORITIES.includes(rawResult.priority)
    ? rawResult.priority
    : null;

  if (!category || !priority) {
    return null;
  }

  const severityReason =
    typeof rawResult.severity_reason === 'string' && rawResult.severity_reason.trim()
      ? rawResult.severity_reason.trim()
      : 'No explanation provided.';

  const suggestedAction =
    typeof rawResult.suggested_action === 'string' && rawResult.suggested_action.trim()
      ? rawResult.suggested_action.trim()
      : 'Inspect the issue and schedule maintenance.';

  const safetyWarning =
    typeof rawResult.safety_warning === 'string' && rawResult.safety_warning.trim()
      ? rawResult.safety_warning.trim()
      : 'No immediate safety hazard reported. Follow standard office safety procedures.';

  return {
    category,
    priority,
    severity_reason: severityReason,
    suggested_action: suggestedAction,
    safety_warning: safetyWarning,
    ai_available: true
  };
}

/**
 * analyzeMaintenanceRequest
 * Sends a maintenance request to Gemini and returns validated structured JSON.
 */
async function analyzeMaintenanceRequest({ employeeName, department, location, description }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return createFallbackAnalysis('GEMINI_API_KEY is not configured. Request saved for manual review.');
  }

  const modelName = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `
You are an office facilities maintenance triage assistant.
Analyze the following employee maintenance report and return structured JSON.

Priority Rules:
- Critical: Immediate danger, electrical fire risk, exposed live wires, smoke, gas leak, or serious safety hazards.
- High: Major disruption to work or significant property damage risk (e.g., active water leak, whole office internet outage, broken main AC in extreme heat).
- Medium: Problem affecting normal office operations (e.g., broken desk chair, flickering light, slow Wi-Fi in one room).
- Low: Minor inconvenience that can wait (e.g., squeaky door, loose drawer handle).

Always remind if there is an immediate safety concern in safety_warning.
Note: Recommendations never replace a licensed professional safety inspection.

Report details:
- Employee: ${employeeName}
- Department: ${department}
- Location: ${location}
- Problem Description: ${description}
`.trim();

  try {
    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              enum: ALLOWED_CATEGORIES
            },
            priority: {
              type: Type.STRING,
              enum: ALLOWED_PRIORITIES
            },
            severity_reason: {
              type: Type.STRING
            },
            suggested_action: {
              type: Type.STRING
            },
            safety_warning: {
              type: Type.STRING
            }
          },
          required: [
            'category',
            'priority',
            'severity_reason',
            'suggested_action',
            'safety_warning'
          ]
        }
      }
    });

    const parsed = JSON.parse(response.text);
    const validated = validateAiResult(parsed);

    if (!validated) {
      return createFallbackAnalysis('Gemini returned unexpected values. Request saved for manual review.');
    }

    return validated;
  } catch (error) {
    console.error('Gemini API analysis failed:', error.message);
    return createFallbackAnalysis('Gemini API unavailable. Request saved for manual review.');
  }
}

module.exports = {
  ALLOWED_CATEGORIES,
  ALLOWED_PRIORITIES,
  analyzeMaintenanceRequest,
  validateAiResult,
  createFallbackAnalysis
};
