import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import dotenv from 'dotenv'
import path from 'node:path'
import { checkDatabase, pool } from './config/database.js'
import { getMlStatus, predictFileWithMl, predictWithMl } from './services/mlService.js'

dotenv.config()
const app = express()
app.use(helmet())
app.use(cors({ origin: [process.env.CLIENT_ORIGIN || 'http://localhost:5173', 'http://127.0.0.1:5173'] }))
app.use(express.json({ limit: '100mb' }))

app.get('/', (_req, res) => res.json({ service: 'wifisense-api', status: 'ok', endpoints: ['GET /api/health', 'GET /api/system/status', 'POST /api/inference/predict', 'POST /api/inference/predict-file'] }))

const demoPredictions = []
const savePrediction = async (prediction) => {
  demoPredictions.unshift(prediction)
  demoPredictions.splice(100)
  try {
    const detectedActivities = prediction.detected_activities || [{ activity: prediction.activity, confidence: prediction.confidence }]
    const allProbabilities = prediction.all_probabilities || prediction.probabilities || {}
    const [result] = await pool.execute(
      'INSERT INTO activity_predictions (activity, confidence, timestamp, model_version, detected_activities, all_probabilities) VALUES (?, ?, ?, ?, ?, ?)',
      [prediction.activity, prediction.confidence, new Date(prediction.timestamp), prediction.modelVersion, JSON.stringify(detectedActivities), JSON.stringify(allProbabilities)],
    )
    if (prediction.activity === 'FALL') {
      await pool.execute('INSERT INTO fall_alerts (prediction_id, confidence, detected_at) VALUES (?, ?, ?)', [result.insertId, prediction.confidence, new Date(prediction.timestamp)])
    }
  } catch (error) {
    console.warn(`Prediction persistence unavailable: ${error.code || error.message}`)
  }
}
const listPredictions = () => demoPredictions
const getPredictions = async (limit) => {
  try {
    const [rows] = await pool.execute('SELECT id, activity, confidence, timestamp, model_version AS modelVersion, detected_activities, all_probabilities FROM activity_predictions ORDER BY timestamp DESC LIMIT ?', [limit])
    return rows.map((row) => {
      const detectedActivities = typeof row.detected_activities === 'string' ? JSON.parse(row.detected_activities) : row.detected_activities || []
      const allProbabilities = typeof row.all_probabilities === 'string' ? JSON.parse(row.all_probabilities) : row.all_probabilities || {}
      return {
        ...row,
        confidence: Number(row.confidence),
        detected_activities: detectedActivities,
        all_probabilities: allProbabilities,
        probabilities: allProbabilities,
      }
    })
  } catch {
    return listPredictions().slice(0, limit)
  }
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'wifisense-api', timestamp: new Date().toISOString() }))
app.get('/api/system/status', async (_req, res) => res.json({ api: { connected: true }, database: await checkDatabase(), mlService: await getMlStatus(), socket: { connected: true }, mockService: { connected: process.env.MOCK_PREDICTIONS === 'true' } }))
app.get('/api/ml/status', async (_req, res) => res.json(await getMlStatus()))
const publishPrediction = async (req, prediction) => {
  await savePrediction(prediction)
  req.app.get('io')?.emit('prediction', prediction)
}
app.post('/api/inference/predict', async (req, res) => {
  if (!Array.isArray(req.body?.samples)) return res.status(400).json({ error: 'samples must be a numeric matrix' })
  try {
    const prediction = await predictWithMl(req.body.samples)
    await publishPrediction(req, prediction)
    res.status(201).json(prediction)
  } catch (error) {
    res.status(error.status || 503).json({ error: error.message })
  }
})
app.post('/api/inference/predict-file', express.raw({ type: 'application/octet-stream', limit: '100mb' }), async (req, res) => {
  const filename = path.win32.basename(String(req.query.filename || 'csi.npy'))
  if (path.extname(filename).toLowerCase() !== '.npy') return res.status(400).json({ error: 'Please upload a .npy CSI amplitude file.' })
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'The uploaded file is empty.' })
  try {
    const prediction = await predictFileWithMl(req.body, filename)
    await publishPrediction(req, prediction)
    res.status(201).json(prediction)
  } catch (error) {
    res.status(error.status || 503).json({ error: error.message })
  }
})
app.get('/api/predictions', async (req, res) => { const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100); const data = await getPredictions(limit); res.json({ data, total: data.length }) })
app.get('/api/predictions/latest', async (_req, res) => res.json((await getPredictions(1))[0] || null))
app.get('/api/sessions', (_req, res) => res.json({ data: [{ id: 1, name: 'Morning observation', startedAt: new Date().toISOString(), status: 'active' }] }))
app.get('/api/model', async (_req, res) => {
  const status = await getMlStatus()
  res.json({
    name: status.modelVersion || 'WiMans Amp-Only ResCNN-BiLSTM-Attn',
    version: status.available ? 'Loaded' : 'Not connected',
    framework: status.available ? 'PyTorch' : 'Not available',
    input: 'WiFi CSI amplitude',
    classes: status.classes?.length || 0,
    metrics: { accuracy: null, precision: null, recall: null, f1Score: null },
  })
})
app.get('/api/analytics/summary', async (_req, res) => { const rows = await getPredictions(100); res.json({ totalDetections: rows.length, averageConfidence: rows.length ? rows.reduce((sum, item) => sum + item.confidence, 0) / rows.length : null, sessions: 1 }) })
app.get('/api/analytics/activity-distribution', async (_req, res) => {
  const [rows, status] = await Promise.all([getPredictions(100), getMlStatus()])
  const activities = [...new Set([
    'EMPTY', 'LYING', 'SIT', 'SIT-DOWN', 'STAND', 'STAND-UP', 'WALK', 'FALL',
    ...(status.classes || []).map((activity) => activity.replace(/_/g, '-').toUpperCase()),
  ])]
  res.json({ data: activities.map((activity) => ({ activity, count: rows.filter((item) => item.activity === activity).length })) })
})
app.get('/api/analytics/timeline', async (_req, res) => res.json({ data: await getPredictions(50) }))
app.get('/api/alerts/falls', async (_req, res) => { try { const [rows] = await pool.execute('SELECT id, prediction_id AS predictionId, confidence, detected_at AS detectedAt, acknowledged, acknowledged_at AS acknowledgedAt FROM fall_alerts ORDER BY detected_at DESC LIMIT 100'); res.json({ data: rows }) } catch { res.json({ data: listPredictions().filter((item) => item.activity === 'FALL').map((item) => ({ ...item, acknowledged: false })) }) } })
app.patch('/api/alerts/falls/:id/acknowledge', async (req, res) => { try { await pool.execute('UPDATE fall_alerts SET acknowledged = TRUE, acknowledged_at = NOW(3) WHERE id = ?', [req.params.id]) } catch {} res.json({ id: req.params.id, acknowledged: true, acknowledgedAt: new Date().toISOString() }) })

export { app, savePrediction }
