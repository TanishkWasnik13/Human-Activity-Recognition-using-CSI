import axios from 'axios'

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api', timeout: 5000 })
export const endpoints = {
  predictions: (params) => api.get('/predictions', { params }),
  latestPrediction: () => api.get('/predictions/latest'),
  status: () => api.get('/system/status'),
  model: () => api.get('/model'),
  distribution: () => api.get('/analytics/activity-distribution'),
  timeline: () => api.get('/analytics/timeline'),
  mlStatus: () => api.get('/ml/status'),
  fallAlerts: () => api.get('/alerts/falls'),
  acknowledgeFallAlert: (id) => api.patch(`/alerts/falls/${id}/acknowledge`),
  receiverStatus: () => api.get('/receiver/status'),
  connectReceiver: (payload) => api.post('/receiver/connect', payload),
  disconnectReceiver: () => api.post('/receiver/disconnect'),
  predict: (samples) => api.post('/inference/predict', { samples }),
  predictFile: (file) => api.post('/inference/predict-file', file, {
    headers: { 'Content-Type': 'application/octet-stream' },
    params: { filename: file.name },
    timeout: 60000,
  }),
  predictPairedCapture: (formData) => api.post('/inference/predict-paired', formData, { timeout: 60000 }),
}
