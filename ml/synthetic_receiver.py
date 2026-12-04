"""Synthetic Wi-Fi CSI (N, 270) amplitude wave streamer for pipeline testing.

Generates baseline CSI amplitude + motion-modulated multipath packets of shape
(N, 270) and pushes chunks every 0.5s to the Node backend receiver bridge
(http://localhost:4000/api/receiver/packets) to drive the ring buffer,
ML model inference, DB persistence, and Live Monitoring wave UI.

Note: Synthetic waves test pipeline flow and latency, not real human activity accuracy.
"""

import argparse
import json
import time
import urllib.error
import urllib.request

import numpy as np


def _post_json(url: str, payload: dict, timeout: float = 5.0) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = {"error": body}
        return err.code, parsed


def generate_csi_chunk(
    n_packets: int,
    t_offset: float,
    sample_rate_hz: float,
    rng: np.random.Generator,
) -> np.ndarray:
    """Generate (n_packets, 270) baseline + motion-modulated CSI amplitudes."""
    t = t_offset + np.arange(n_packets, dtype=np.float32) / sample_rate_hz
    subcarriers = np.linspace(0.0, 2.0 * np.pi, 270, dtype=np.float32)

    # Subcarrier baseline profile (3x3 MIMO x 30 subcarriers)
    baseline = 18.0 + 4.5 * np.sin(subcarriers * 1.5) + 1.8 * np.cos(subcarriers * 4.0)

    # Motion-modulated envelope (simulates walking/waving Doppler-like amplitude modulation)
    motion_freq = 1.1 + 0.35 * np.sin(0.15 * t)
    motion_wave = 3.2 * np.sin(2.0 * np.pi * motion_freq * t)[:, None]
    spatial_phase = np.sin(subcarriers * 2.5 + 0.8 * t[:, None])

    noise = rng.normal(0.0, 0.45, size=(n_packets, 270)).astype(np.float32)
    amplitudes = np.clip(baseline[None, :] + motion_wave * spatial_phase + noise, 0.1, None)
    return np.round(amplitudes, 4)


def main() -> None:
    parser = argparse.ArgumentParser(description="Stream synthetic (N, 270) CSI waves to the Node bridge.")
    parser.add_argument("--backend-url", default="http://localhost:4000", help="Node backend base URL")
    parser.add_argument("--chunk-size", type=int, default=100, help="Packets per 0.5s chunk (default: 100)")
    parser.add_argument("--interval", type=float, default=0.5, help="Seconds between chunks (default: 0.5)")
    parser.add_argument("--auto-connect", action="store_true", help="Automatically connect the receiver on start")
    args = parser.parse_args()

    base_url = args.backend_url.rstrip("/")
    rng = np.random.default_rng(42)

    if args.auto_connect:
        status, resp = _post_json(
            f"{base_url}/api/receiver/connect",
            {"source": "Synthetic CSI Receiver (N, 270)"},
        )
        print(f"[connect] HTTP {status}: connected={resp.get('connected')}")

    print(
        f"Streaming ({args.chunk_size}, 270) CSI chunks every {args.interval}s -> {base_url}/api/receiver/packets"
    )
    print("Click 'Connect receiver' in Live Monitoring (http://127.0.0.1:5173/monitoring) if not auto-connected.")

    t_offset = 0.0
    sample_rate_hz = args.chunk_size / args.interval

    try:
        while True:
            started = time.perf_counter()
            chunk = generate_csi_chunk(args.chunk_size, t_offset, sample_rate_hz, rng)
            t_offset += args.interval

            try:
                status, resp = _post_json(
                    f"{base_url}/api/receiver/packets",
                    {"packets": chunk.tolist()},
                    timeout=10.0,
                )
                if status == 409:
                    print("[waiting] Receiver is disconnected in UI. Waiting...")
                elif status >= 400:
                    print(f"[error] HTTP {status}: {resp}")
                else:
                    pred = resp.get("prediction")
                    pred_str = (
                        f" | model={pred['activity']} ({pred['confidence'] * 100:.1f}%)"
                        if pred
                        else ""
                    )
                    print(
                        f"[stream] +{resp.get('accepted')} pkts | "
                        f"buffer={resp.get('bufferCount')}/{resp.get('windowSize')}{pred_str}"
                    )
            except urllib.error.URLError as err:
                print(f"[offline] Backend unreachable ({err.reason}). Retrying...")

            elapsed = time.perf_counter() - started
            sleep_for = max(0.0, args.interval - elapsed)
            if sleep_for > 0:
                time.sleep(sleep_for)
    except KeyboardInterrupt:
        print("\nStopped synthetic CSI receiver.")


if __name__ == "__main__":
    main()
