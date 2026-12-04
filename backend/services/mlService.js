const mlServiceUrl = (process.env.ML_SERVICE_URL || 'http://localhost:4100').replace(/\/$/, '')
const modelVersion = 'WiMans Amp-Only ResCNN-BiLSTM-Attn'

async function readResponse(response) {
  const payload = await response.json()
  if (!response.ok) {
    const error = new Error(payload.detail || payload.error || 'ML inference failed')
    error.status = response.status
    throw error
  }
  return payload
}

function normalizeActivity(activity) {
  return String(activity).replace(/_/g, '-').toUpperCase()
}

function normalizePrediction(payload) {
  const primary = payload.detected_activities?.[0]
  const activity = payload.activity || primary?.activity
  const confidence = payload.confidence ?? primary?.confidence
  if (!activity || !Number.isFinite(Number(confidence))) {
    throw new Error('The ML service returned an invalid prediction.')
  }

  const sourceProbabilities = payload.probabilities || payload.all_probabilities || {}
  const probabilities = Object.fromEntries(
    Object.entries(sourceProbabilities).map(([key, value]) => [normalizeActivity(key), Number(value)]),
  )

  return {
    ...payload,
    activity: normalizeActivity(activity),
    confidence: Number(confidence),
    probabilities,
    modelVersion: payload.modelVersion || modelVersion,
    timestamp: payload.timestamp || new Date().toISOString(),
  }
}

export async function getMlStatus() {
  try {
    const response = await fetch(`${mlServiceUrl}/health`)
    return await readResponse(response)
  } catch (error) {
    return { available: false, error: error.message, modelVersion: 'Not available' }
  }
}

export async function predictWithMl(samples) {
  const response = await fetch(`${mlServiceUrl}/predict`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ samples }) })
  return normalizePrediction(await readResponse(response))
}

export async function predictFileWithMl(buffer, filename) {
  const form = new FormData()
  form.append('file', new Blob([buffer], { type: 'application/octet-stream' }), filename)
  const response = await fetch(`${mlServiceUrl}/predict-file`, { method: 'POST', body: form })
  return normalizePrediction(await readResponse(response))
}

export async function predictPairedWithMl({ amplitude, phase, environment, wifiBand }) {
  const form = new FormData()
  form.append('amplitude', new Blob([amplitude.buffer]), amplitude.originalname)
  form.append('phase', new Blob([phase.buffer]), phase.originalname)
  form.append('environment', environment)
  form.append('wifi_band', wifiBand)
  const response = await fetch(`${mlServiceUrl}/predict-paired`, { method: 'POST', body: form })
  const payload = await readResponse(response)
  return {
    ...payload,
    v3: normalizePrediction(payload.v3),
    amp_only: normalizePrediction(payload.amp_only),
  }
}
