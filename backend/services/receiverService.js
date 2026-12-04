import { predictWithMl } from './mlService.js'

const WINDOW_PACKETS = 2900
const STRIDE_PACKETS = 500
const MAX_WAVE_POINTS = 240

const state = {
  connected: false,
  source: 'Wi-Fi CSI Receiver',
  packetsReceived: 0,
  packetsSincePrediction: 0,
  lastPacketAt: null,
  processing: false,
  buffer: [],
  waveHistory: [],
  latestPrediction: null,
}

function normalizePacket(packet) {
  if (!Array.isArray(packet)) return null
  const flat = packet.flat(Infinity).map(Number)
  if (flat.length !== 270 || flat.some((value) => !Number.isFinite(value))) {
    return null
  }
  return flat
}

function normalizePackets(rawPackets) {
  if (!Array.isArray(rawPackets) || rawPackets.length === 0) return []
  if (typeof rawPackets[0] === 'number') {
    const single = normalizePacket(rawPackets)
    return single ? [single] : []
  }
  return rawPackets.map(normalizePacket).filter(Boolean)
}

function computeWaveAmplitude(packet) {
  let sum = 0
  for (let index = 0; index < packet.length; index += 1) {
    sum += Math.abs(packet[index])
  }
  return Number((sum / packet.length).toFixed(4))
}

export function getReceiverStatus() {
  return {
    connected: state.connected,
    source: state.source,
    packetsReceived: state.packetsReceived,
    bufferCount: state.buffer.length,
    windowSize: WINDOW_PACKETS,
    strideSize: STRIDE_PACKETS,
    lastPacketAt: state.lastPacketAt,
    processing: state.processing,
    waveHistory: state.waveHistory,
    latestPrediction: state.latestPrediction,
  }
}

export function connectReceiver({ source } = {}, io) {
  state.connected = true
  state.source = (source && String(source).trim()) || 'Wi-Fi CSI Receiver'
  state.packetsReceived = 0
  state.packetsSincePrediction = 0
  state.lastPacketAt = null
  state.buffer = []
  state.waveHistory = []
  state.latestPrediction = null
  const status = getReceiverStatus()
  io?.emit('receiver-status', status)
  return status
}

export function disconnectReceiver(io) {
  state.connected = false
  state.processing = false
  state.packetsSincePrediction = 0
  state.buffer = []
  const status = getReceiverStatus()
  io?.emit('receiver-status', status)
  return status
}

export async function ingestReceiverPackets({ packets, io, savePrediction }) {
  if (!state.connected) {
    const error = new Error('Receiver is disconnected. Connect the receiver to capture CSI signals.')
    error.status = 409
    throw error
  }

  const normalized = normalizePackets(packets)
  if (normalized.length === 0) {
    const error = new Error('Expected non-empty CSI packets shaped (N, 270) or (N, 3, 3, 30).')
    error.status = 400
    throw error
  }

  const wavePoints = []
  for (const packet of normalized) {
    state.buffer.push(packet)
    if (state.buffer.length > WINDOW_PACKETS) {
      state.buffer.shift()
    }
    state.packetsReceived += 1
    state.packetsSincePrediction += 1
    const amplitude = computeWaveAmplitude(packet)
    wavePoints.push(amplitude)
    state.waveHistory.push(amplitude)
    if (state.waveHistory.length > MAX_WAVE_POINTS) {
      state.waveHistory.shift()
    }
  }

  state.lastPacketAt = new Date().toISOString()

  io?.emit('csi-wave', {
    points: wavePoints,
    waveHistory: state.waveHistory,
    packetsReceived: state.packetsReceived,
    bufferCount: state.buffer.length,
    windowSize: WINDOW_PACKETS,
    lastPacketAt: state.lastPacketAt,
  })

  if (
    state.buffer.length === WINDOW_PACKETS
    && state.packetsSincePrediction >= STRIDE_PACKETS
    && !state.processing
  ) {
    state.packetsSincePrediction = 0
    state.processing = true
    io?.emit('receiver-status', getReceiverStatus())
    try {
      const windowSlice = state.buffer.slice(-WINDOW_PACKETS)
      const prediction = await predictWithMl(windowSlice)
      state.latestPrediction = prediction
      if (savePrediction) {
        await savePrediction(prediction)
      }
      io?.emit('prediction', prediction)
    } finally {
      state.processing = false
      io?.emit('receiver-status', getReceiverStatus())
    }
  }

  return {
    accepted: normalized.length,
    packetsReceived: state.packetsReceived,
    bufferCount: state.buffer.length,
    windowSize: WINDOW_PACKETS,
    prediction: state.latestPrediction,
  }
}
