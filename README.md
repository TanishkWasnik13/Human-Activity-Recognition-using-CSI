# Human Activity Recognition using WiFi CSI

A deep learning pipeline for **Human Activity Recognition (HAR)** using **Channel State Information (CSI)** from commodity WiFi hardware. This project processes raw CSI packets, extracts amplitude & phase features, and trains CNN, CNN-LSTM, and Transformer models — all without any cameras or wearable sensors.

---

## 📌 Dataset

This project uses the **MultiEnvironment WiFi CSI Dataset** (not included in this repository due to size).

- **Source:** [Kaggle – MultiEnv CSI Dataset](https://www.kaggle.com/)
- Place the raw dataset files under `data/raw/multienv/`

---

## 🗂️ Project Structure

```
.
├── data/                      # (NOT tracked by Git — download separately)
│   ├── raw/multienv/          # Raw CSV CSI files
│   ├── processed/             # Memory-mapped .npy arrays (generated)
│   └── metadata/              # Inventory & audit CSVs (generated)
│
├── models/                    # Saved model weights (generated, NOT tracked)
│
├── notebooks/                 # Exploration & analysis notebooks
│   ├── 01_dataset_inventory.ipynb
│   ├── 02_dataset_audit.ipynb
│   ├── 03_metadata_analysis.ipynb
│   ├── 04_csi_parsing.ipynb
│   ├── 05_signal_cleaning.ipynb
│   ├── 06_window_segmentation.ipynb
│   ├── 07_feature_extraction.ipynb
│   ├── 08_feature_selection.ipynb
│   ├── 09_baseline_models.ipynb
│   ├── 10_deep_learning.ipynb
│   └── 11_evaluation.ipynb
│
├── scripts/                   # Runnable pipeline scripts
│   ├── build_features.py          # Handcrafted feature extraction
│   ├── build_processed_dataset.py # CSI parsing → cleaned windows → memmap .npy
│   ├── train_baselines.py         # Random Forest, SVM, XGBoost training
│   └── train_deep.py              # CNN / CNN-LSTM / Transformer training
│
├── src/                       # Core library modules
│   ├── audit.py               # Dataset quality auditing
│   ├── cleaning.py            # Hampel filter, Butterworth filter, phase sanitization
│   ├── csi_parsing.py         # Complex CSI → amplitude & phase
│   ├── data_discovery.py      # File discovery & filename parsing
│   ├── feature_selection.py   # Variance threshold & correlation-based selection
│   ├── features.py            # Statistical & frequency feature extraction
│   ├── models_baseline.py     # Sklearn baseline model wrappers
│   ├── models_deep.py         # PyTorch CNN, CNN-LSTM, Transformer definitions
│   ├── preprocessing.py       # Packet QC, window segmentation, subject-wise splits
│   └── __init__.py
│
├── edai-ty.ipynb              # Main project notebook (end-to-end walkthrough)
├── requirements.txt
└── .gitignore
```

---

## ⚙️ Setup

```bash
# 1. Clone the repo
git clone https://github.com/TanishkWasnik13/Human-Activity-Recognition-using-CSI.git
cd Human-Activity-Recognition-using-CSI

# 2. Create a virtual environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Linux / Mac

# 3. Install dependencies
pip install -r requirements.txt
```

---

## 🚀 Pipeline

### Step 1 — Preprocess Raw CSI into Windows
```bash
python scripts/build_processed_dataset.py
```
Reads raw CSV files from `data/raw/multienv/`, applies Hampel + Butterworth filtering + phase sanitization, segments sliding windows (320 packets, 50% overlap), and saves memory-mapped `.npy` arrays.

### Step 2 — Train Baseline Models
```bash
python scripts/train_baselines.py
```
Trains Random Forest, SVM, and XGBoost classifiers on handcrafted features.

### Step 3 — Train Deep Learning Models
```bash
python scripts/train_deep.py
```
Trains 1D-CNN, CNN-LSTM, and Transformer models on raw amplitude+phase windows using PyTorch.

---

## 🧠 Models

| Model         | Type        | Input          |
|---------------|-------------|----------------|
| Random Forest | Baseline    | Handcrafted features |
| SVM           | Baseline    | Handcrafted features |
| XGBoost       | Baseline    | Handcrafted features |
| 1D-CNN        | Deep        | Amplitude + Phase windows |
| CNN-LSTM      | Deep        | Amplitude + Phase windows |
| Transformer   | Deep        | Amplitude + Phase windows |

---

## 📊 Notebooks

Explore the `notebooks/` directory for step-by-step analysis:

| Notebook | Description |
|----------|-------------|
| `01_dataset_inventory` | File discovery and inventory creation |
| `02_dataset_audit` | Data quality audit |
| `03_metadata_analysis` | Subject / activity distribution |
| `04_csi_parsing` | Parsing raw CSI strings to complex numbers |
| `05_signal_cleaning` | Hampel, Butterworth, Phase sanitization |
| `06_window_segmentation` | Sliding window extraction |
| `07_feature_extraction` | Statistical & spectral feature engineering |
| `08_feature_selection` | Feature ranking and selection |
| `09_baseline_models` | ML baselines: RF, SVM, XGBoost |
| `10_deep_learning` | CNN / CNN-LSTM / Transformer training |
| `11_evaluation` | Final comparison & metrics |

---

## 📋 Requirements

See [requirements.txt](requirements.txt).

---

## 👤 Author

**Tanishk Wasnik** — Third Year Engineering, Data Analytics & AI
