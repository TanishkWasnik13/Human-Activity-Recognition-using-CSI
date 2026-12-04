import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

from ml.model_service import WiFiHARInferenceEngine


MODEL_VERSION = "WiMans Amp-Only ResCNN-BiLSTM-Attn"
MODEL_BUNDLE_PATH = Path(
    os.environ.get(
        "MODEL_BUNDLE_PATH",
        Path(__file__).parent / "model" / "wimans_amp_only_har_bundle.pt",
    )
)
WINDOW_PACKETS = 2900
STRIDE_PACKETS = 500

app = FastAPI(title="Wi-Fi CSI Multi-Person HAR API")
engine = WiFiHARInferenceEngine(
    bundle_path=str(MODEL_BUNDLE_PATH),
    window_packets=WINDOW_PACKETS,
    stride_packets=STRIDE_PACKETS,
)


class PredictRequest(BaseModel):
    samples: Any


def _format_prediction(result: dict) -> dict:
    detected = result["detected_activities"]
    return {
        **result,
        "activity": detected[0]["activity"],
        "confidence": detected[0]["confidence"],
        "probabilities": result["all_probabilities"],
        "modelVersion": MODEL_VERSION,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def _predict(raw_amp: Any) -> dict:
    try:
        arr = np.asarray(raw_amp, dtype=np.float32)
    except (TypeError, ValueError) as error:
        raise HTTPException(status_code=422, detail="CSI samples must be a numeric array.") from error

    valid_shape = (
        arr.ndim == 2 and arr.shape[1] == 270
    ) or (arr.ndim == 4 and arr.shape[1:] == (3, 3, 30))
    if not valid_shape or arr.shape[0] == 0:
        raise HTTPException(
            status_code=422,
            detail="Expected a non-empty CSI array shaped (T, 270) or (T, 3, 3, 30).",
        )

    try:
        return _format_prediction(engine.predict_sequence(arr))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "available": True,
        "device": str(engine.device),
        "classes": engine.activities,
        "modelVersion": MODEL_VERSION,
    }


@app.post("/predict")
def predict(request: PredictRequest) -> dict:
    return _predict(request.samples)


@app.post("/predict-file")
async def predict_file(file: UploadFile = File(...)) -> dict:
    if not file.filename or Path(file.filename).suffix.lower() != ".npy":
        raise HTTPException(status_code=400, detail="Please upload a .npy CSI amplitude file.")

    try:
        raw_amp = np.load(file.file, allow_pickle=False)
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=422, detail="The uploaded file is not a valid .npy array.") from error

    return {"filename": file.filename, **_predict(raw_amp)}


@app.websocket("/ws/stream")
async def stream_csi(websocket: WebSocket) -> None:
    await websocket.accept()
    stream_engine = WiFiHARInferenceEngine(
        bundle_path=str(MODEL_BUNDLE_PATH),
        window_packets=WINDOW_PACKETS,
        stride_packets=STRIDE_PACKETS,
    )
    try:
        while True:
            payload = await websocket.receive_json()
            if "window" in payload:
                await websocket.send_json(_predict(payload["window"]))
            elif "packets" in payload:
                result = stream_engine.push_packets(payload["packets"])
                if result is not None:
                    await websocket.send_json(_format_prediction(result))
            else:
                await websocket.send_json({"error": "Send either a window or packets array."})
    except WebSocketDisconnect:
        pass
