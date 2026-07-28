import os
import sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from tqdm import tqdm

# Ensure the root and src directories are in python path
sys.path.append(os.path.abspath("."))
sys.path.append(os.path.abspath("src"))

from src.features import extract_all_features

def extract_features_for_single_window(args):
    amp_window, phase_window = args
    return extract_all_features(amp_window, phase_window)

def extract_features_split(amp_windows, phase_windows, split_name):
    """
    Extracts features for all windows in a split concurrently.
    """
    n_samples = len(amp_windows)
    print(f"Extracting features for {split_name} split ({n_samples} windows)...")
    
    # Bundle arguments for map
    tasks = [(amp_windows[i], phase_windows[i]) for i in range(n_samples)]
    
    # Process in parallel
    with ProcessPoolExecutor() as executor:
        features = list(tqdm(executor.map(extract_features_for_single_window, tasks), total=n_samples, desc=f"Features ({split_name})"))
        
    return np.array(features)

def main():
    print("=== WiFi CSI Feature Extraction Pipeline ===")
    
    amp_train_path = "data/processed/amplitude/X_train.npy"
    if not os.path.exists(amp_train_path):
        print(f"Processed dataset not found! Run scripts/build_processed_dataset.py first.")
        sys.exit(1)
        
    # Load raw windows using memory mapping (mmap_mode='r' uses 0 RAM!)
    print("Loading memory-mapped window arrays...")
    X_train_amp = np.load("data/processed/amplitude/X_train.npy", mmap_mode='r')
    X_train_phase = np.load("data/processed/phase/X_train.npy", mmap_mode='r')
    y_train = np.load("data/processed/labels/y_train.npy", mmap_mode='r')
    
    X_val_amp = np.load("data/processed/amplitude/X_val.npy", mmap_mode='r')
    X_val_phase = np.load("data/processed/phase/X_val.npy", mmap_mode='r')
    y_val = np.load("data/processed/labels/y_val.npy", mmap_mode='r')
    
    X_test_amp = np.load("data/processed/amplitude/X_test.npy", mmap_mode='r')
    X_test_phase = np.load("data/processed/phase/X_test.npy", mmap_mode='r')
    y_test = np.load("data/processed/labels/y_test.npy", mmap_mode='r')
    
    # Extract features for each split
    X_train_feats = extract_features_split(X_train_amp, X_train_phase, "Train")
    X_val_feats = extract_features_split(X_val_amp, X_val_phase, "Val")
    X_test_feats = extract_features_split(X_test_amp, X_test_phase, "Test")
    
    print(f"Feature matrix shapes:\n  Train: {X_train_feats.shape}\n  Val:   {X_val_feats.shape}\n  Test:  {X_test_feats.shape}")
    
    # Save the features dataset
    output_path = "data/processed/features_dataset.npz"
    print(f"Saving features to: {output_path}...")
    np.savez_compressed(
        output_path,
        X_train_feats=X_train_feats,
        y_train=np.array(y_train),
        X_val_feats=X_val_feats,
        y_val=np.array(y_val),
        X_test_feats=X_test_feats,
        y_test=np.array(y_test)
    )
    print("Feature extraction complete! Saved successfully.")

if __name__ == "__main__":
    main()
