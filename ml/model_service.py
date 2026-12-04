import time
from collections import deque
import numpy as np
from scipy.ndimage import uniform_filter1d
import torch
import torch.nn as nn
import torch.nn.functional as F


class AmpResBlock1D(nn.Module):
    def __init__(self, in_ch, out_ch, downsample=True, dropout=0.25):
        super().__init__()
        half = out_ch // 2
        self.b3 = nn.Sequential(
            nn.Conv1d(in_ch, half, 3, padding=1, bias=False),
            nn.BatchNorm1d(half),
            nn.GELU(),
        )
        self.b7 = nn.Sequential(
            nn.Conv1d(in_ch, half, 7, padding=3, bias=False),
            nn.BatchNorm1d(half),
            nn.GELU(),
        )
        self.merge = nn.Sequential(
            nn.Conv1d(out_ch, out_ch, 3, padding=1, bias=False),
            nn.BatchNorm1d(out_ch),
        )
        self.skip = (
            nn.Sequential(nn.Conv1d(in_ch, out_ch, 1, bias=False), nn.BatchNorm1d(out_ch))
            if in_ch != out_ch
            else nn.Identity()
        )
        self.se = nn.Sequential(
            nn.Linear(out_ch, out_ch // 4),
            nn.GELU(),
            nn.Linear(out_ch // 4, out_ch),
            nn.Sigmoid(),
        )
        self.pool = nn.MaxPool1d(2, 2) if downsample else nn.Identity()
        self.drop = nn.Dropout(dropout)

    def forward(self, x):
        h = F.gelu(self.merge(torch.cat([self.b3(x), self.b7(x)], dim=1)) + self.skip(x))
        w = self.se(h.mean(dim=-1)).unsqueeze(-1)
        return self.drop(self.pool(h * w))


class ClassSpecificAttention(nn.Module):
    def __init__(self, hidden_dim, num_classes):
        super().__init__()
        self.attn_proj = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.Tanh(),
            nn.Linear(hidden_dim // 2, num_classes),
        )
        self.class_fc = nn.Linear(hidden_dim, num_classes)

    def forward(self, seq_out):
        weights = F.softmax(self.attn_proj(seq_out), dim=1)
        ctx = torch.einsum("btc,bth->bch", weights, seq_out)
        logits = (ctx * self.class_fc.weight.unsqueeze(0)).sum(dim=-1) + self.class_fc.bias
        return logits


class AmplitudeOnlyResCNNBiLSTMAttn(nn.Module):
    def __init__(self, in_dim=540, cnn_ch=192, lstm_hidden=192, num_classes=10, dropout=0.35):
        super().__init__()
        self.stem = nn.Sequential(
            AmpResBlock1D(in_dim, cnn_ch, downsample=True, dropout=dropout * 0.7),
            AmpResBlock1D(cnn_ch, cnn_ch, downsample=True, dropout=dropout * 0.7),
        )
        self.norm = nn.LayerNorm(cnn_ch)
        self.bilstm = nn.LSTM(
            cnn_ch, lstm_hidden, num_layers=2, batch_first=True, bidirectional=True, dropout=dropout
        )
        self.seq_norm = nn.LayerNorm(lstm_hidden * 2)
        self.attn_head = ClassSpecificAttention(lstm_hidden * 2, num_classes)

    def forward(self, x):
        h = self.stem(x.transpose(1, 2)).transpose(1, 2)
        h = self.norm(h)
        out, _ = self.bilstm(h)
        return self.attn_head(self.seq_norm(out))


class WiFiHARInferenceEngine:
    def __init__(self, bundle_path: str, window_packets: int = 3000, stride_packets: int = 500):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        bundle = torch.load(bundle_path, map_location=self.device, weights_only=False)

        self.activities = list(bundle["activities"])
        self.thresholds = np.asarray(bundle["thresholds"], dtype=np.float32)
        self.target_len = int(bundle.get("target_len", 300))

        self.model = AmplitudeOnlyResCNNBiLSTMAttn(num_classes=len(self.activities)).to(self.device)
        self.model.load_state_dict(bundle["model_state_dict"])
        self.model.eval()

        self.window_packets = window_packets
        self.stride_packets = stride_packets
        self.buffer = deque(maxlen=window_packets)
        self.packets_since_pred = 0

    def preprocess(self, raw_amp: np.ndarray) -> torch.Tensor:
        """
        raw_amp: (T, 3, 3, 30) or (T, 270) float array
        Returns tensor of shape (1, 300, 540)
        """
        arr = np.asarray(raw_amp, dtype=np.float32)
        if arr.ndim == 4:
            arr = arr.reshape(arr.shape[0], -1)
        elif arr.ndim != 2 or arr.shape[1] != 270:
            raise ValueError(f"Expected shape (T, 3, 3, 30) or (T, 270), got {arr.shape}")

        T = arr.shape[0]
        arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
        arr = uniform_filter1d(arr, size=5, axis=0, mode="nearest")

        old_idx = np.linspace(0, T - 1, num=T)
        new_idx = np.linspace(0, T - 1, num=self.target_len)
        resampled = np.empty((self.target_len, 270), dtype=np.float32)
        for c in range(270):
            resampled[:, c] = np.interp(new_idx, old_idx, arr[:, c])

        mean = resampled.mean(axis=0, keepdims=True)
        std = resampled.std(axis=0, keepdims=True) + 1e-6
        norm_amp = (resampled - mean) / std

        amp_diff = np.diff(norm_amp, axis=0, prepend=norm_amp[:1])
        features = np.concatenate([norm_amp, amp_diff], axis=1)  # (300, 540)
        return torch.from_numpy(features).unsqueeze(0).to(self.device)

    @torch.no_grad()
    def predict_sequence(self, raw_amp: np.ndarray) -> dict:
        t0 = time.perf_counter()
        x = self.preprocess(raw_amp)
        probs = torch.sigmoid(self.model(x)).squeeze(0).cpu().numpy()

        active = [
            {
                "activity": self.activities[i],
                "confidence": round(float(probs[i]), 4),
                "threshold": round(float(self.thresholds[i]), 2),
            }
            for i in np.where(probs >= self.thresholds)[0]
        ]
        active.sort(key=lambda item: item["confidence"], reverse=True)

        if not active:
            top_idx = int(np.argmax(probs))
            active = [
                {
                    "activity": self.activities[top_idx],
                    "confidence": round(float(probs[top_idx]), 4),
                    "threshold": round(float(self.thresholds[top_idx]), 2),
                }
            ]

        all_scores = {
            self.activities[i]: round(float(probs[i]), 4) for i in range(len(self.activities))
        }
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {
            "detected_activities": active,
            "all_probabilities": all_scores,
            "latency_ms": latency_ms,
        }

    def push_packets(self, packets: np.ndarray):
        """
        packets: (N, 3, 3, 30) or (N, 270) incoming live CSI batch
        """
        arr = np.asarray(packets, dtype=np.float32)
        if arr.ndim == 4:
            arr = arr.reshape(arr.shape[0], -1)
        for pkt in arr:
            self.buffer.append(pkt)
            self.packets_since_pred += 1

        if len(self.buffer) == self.window_packets and self.packets_since_pred >= self.stride_packets:
            self.packets_since_pred = 0
            window = np.stack(self.buffer, axis=0)
            return self.predict_sequence(window)
        return None