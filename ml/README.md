# WiMans inference service

The FastAPI service loads `model/wimans_amp_only_har_bundle.pt` and exposes the model to the Node API.
From the repository root, install the dependencies and start it with:

```powershell
python -m pip install -r ml/requirements.txt
python -m uvicorn ml.inference_service:app --host 127.0.0.1 --port 4100
```

The Node backend uses `ML_SERVICE_URL` (default `http://localhost:4100`). Set `MODEL_BUNDLE_PATH` to
override the bundle location. The frontend submits CSI amplitude as a `.npy` file or a JSON array
shaped `(T, 270)` / `(T, 3, 3, 30)` through the Node API.

For an existing MySQL database, apply `database/migrations/001_extend_activity_classes.sql` and
`database/migrations/002_store_multilabel_prediction_scores.sql` to accept every model class and
retain the thresholded activities and per-class scores.
