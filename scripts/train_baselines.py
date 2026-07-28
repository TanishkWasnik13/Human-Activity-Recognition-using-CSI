import os
import sys
import pickle
import numpy as np
from sklearn.preprocessing import StandardScaler

# Ensure the root and src directories are in python path
sys.path.append(os.path.abspath("."))
sys.path.append(os.path.abspath("src"))

from src.models_baseline import run_baseline_pipeline

def main():
    print("=== WiFi CSI Baseline Model Training Pipeline ===")
    
    features_path = "data/processed/features_dataset.npz"
    indices_path = "data/processed/selected_feature_indices.npy"
    
    if not os.path.exists(features_path) or not os.path.exists(indices_path):
        print("Required features or selected indices file missing! Run feature extraction & selection first.")
        sys.exit(1)
        
    data = np.load(features_path)
    selected_indices = np.load(indices_path)
    
    # Extract features using selected indices
    X_train_raw = data["X_train_feats"][:, selected_indices]
    X_test_raw = data["X_test_feats"][:, selected_indices]
    
    # Target label: Activity is index 3 in [env, sub, config, act, trial]
    y_train_raw = data["y_train"][:, 3]
    y_test_raw = data["y_test"][:, 3]
    
    # 1. Map labels to 0-indexed integers (0..11) for XGBoost and model compatibility
    unique_classes = sorted(np.unique(y_train_raw))
    label_map = {c: i for i, c in enumerate(unique_classes)}
    y_train = np.array([label_map[c] for c in y_train_raw])
    y_test = np.array([label_map[c] for c in y_test_raw])
    
    # 2. Scale features using Z-score (critical for SVM convergence and performance)
    print("Scaling features using StandardScaler...")
    scaler = StandardScaler()
    X_train = scaler.fit_transform(X_train_raw)
    X_test = scaler.transform(X_test_raw)
    
    # Save the fitted scaler so we can use it during evaluation if needed
    os.makedirs("models", exist_ok=True)
    with open("models/baseline_feature_scaler.pkl", "wb") as f:
        pickle.dump(scaler, f)
    
    print(f"X_train shape: {X_train.shape}, y_train shape: {y_train.shape}")
    print(f"X_test shape:  {X_test.shape}, y_test shape:  {y_test.shape}")
    
    print("Training SVM, Random Forest, and XGBoost baseline classifiers...")
    results = run_baseline_pipeline(X_train, y_train, X_test, y_test)
    
    models_dir = "models"
    for name, res in results.items():
        safe_name = name.lower().replace(" ", "_")
        model_path = os.path.join(models_dir, f"baseline_{safe_name}.pkl")
        with open(model_path, "wb") as f:
            pickle.dump(res["model"], f)
        print(f"Successfully saved {name} model to: {model_path}")
        
    print("Baseline model training and evaluation pipeline complete!")

if __name__ == "__main__":
    main()
