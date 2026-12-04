import { randomUUID } from 'node:crypto'

const activities = ['EMPTY', 'LYING', 'SIT', 'SIT-DOWN', 'STAND', 'STAND-UP', 'WALK', 'FALL']
const sequence = ['SIT', 'STAND-UP', 'STAND', 'WALK', 'STAND', 'SIT']
let sequenceIndex = 0
let interval

function createPrediction() {
  const activity = Math.random() < 0.06 ? 'FALL' : sequence[sequenceIndex++ % sequence.length]
  const confidence = activity === 'FALL' ? 0.82 + Math.random() * 0.14 : 0.88 + Math.random() * 0.1
  const remaining = 1 - confidence
  const probabilities = Object.fromEntries(activities.map((key) => [key, key === activity ? confidence : remaining / 7]))
  return { id: randomUUID(), activity, confidence: Number(confidence.toFixed(4)), probabilities, timestamp: new Date().toISOString(), modelVersion: 'MOCK-1.0' }
}

export function startMockPredictionService({ io, savePrediction, intervalMs = 5000 }) {
  const emitPrediction = async () => {
    const prediction = createPrediction()
    try { await savePrediction(prediction) } catch (error) { console.error('Could not persist mock prediction:', error.message) }
    io.emit('prediction', prediction)
  }
  interval = setInterval(emitPrediction, intervalMs)
  return () => clearInterval(interval)
}
