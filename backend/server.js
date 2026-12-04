import http from 'node:http'
import dotenv from 'dotenv'
import { Server } from 'socket.io'
import { app, savePrediction } from './app.js'
import { startMockPredictionService } from './services/mockPredictionService.js'
import { getReceiverStatus, ingestReceiverPackets } from './services/receiverService.js'

dotenv.config()
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: [process.env.CLIENT_ORIGIN || 'http://localhost:5173', 'http://127.0.0.1:5173'] } })
app.set('io', io)
io.on('connection', (socket) => {
  socket.emit('stream-status', { connected: true })
  socket.emit('receiver-status', getReceiverStatus())
  socket.on('csi-packets', async (payload, ack) => {
    try {
      const result = await ingestReceiverPackets({
        packets: payload?.packets ?? payload,
        io,
        savePrediction,
      })
      if (typeof ack === 'function') ack({ ok: true, ...result })
    } catch (error) {
      if (typeof ack === 'function') ack({ ok: false, error: error.message })
    }
  })
})
const stopMockService = process.env.MOCK_PREDICTIONS === 'true'
  ? startMockPredictionService({ io, savePrediction, intervalMs: Number(process.env.MOCK_INTERVAL_MS || 5000) })
  : () => {}
const port = Number(process.env.PORT || 4000)
server.listen(port, () => console.log(`WiFiSense API listening on http://localhost:${port}`))
process.on('SIGTERM', () => { stopMockService(); server.close() })
