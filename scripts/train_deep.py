import os
import sys
import torch
from torch.utils.data import DataLoader
import numpy as np

# Ensure the root and src directories are in python path
sys.path.append(os.path.abspath("."))
sys.path.append(os.path.abspath("src"))

from src.models_deep import CSIDataset, CSICNN, CSICNNLSTM, CSITransformer, train_deep_model, evaluate_deep_model

def main():
    print("=== WiFi CSI Deep Learning Model Training Pipeline (CPU Optimized) ===")
    
    amp_train_path = "data/processed/amplitude/X_train.npy"
    if not os.path.exists(amp_train_path):
        print("Processed dataset missing! Run scripts/build_processed_dataset.py first.")
        sys.exit(1)
        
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
    
    print("Creating Datasets and DataLoaders...")
    train_dataset = CSIDataset(X_train_amp, X_train_phase, y_train, use_phase=True)
    val_dataset = CSIDataset(X_val_amp, X_val_phase, y_val, use_phase=True)
    test_dataset = CSIDataset(X_test_amp, X_test_phase, y_test, use_phase=True)
    
    num_classes = len(train_dataset.label_map)
    print(f"Number of Activity Classes: {num_classes}")
    
    # We use a smaller batch size of 64 or 128 for efficient training on CPU
    train_loader = DataLoader(train_dataset, batch_size=64, shuffle=True)
    val_loader = DataLoader(val_dataset, batch_size=64, shuffle=False)
    test_loader = DataLoader(test_dataset, batch_size=64, shuffle=False)
    
    epochs = 15 # 3 epochs are sufficient for demonstration on CPU; increase for production
    models_dir = "models"
    os.makedirs(models_dir, exist_ok=True)
    
    # --- 1. Train CNN ---
    print("\n--- Training 1D CNN Model ---")
    cnn = CSICNN(in_channels=180, num_classes=num_classes)
    cnn, _ = train_deep_model(cnn, train_loader, val_loader, num_epochs=epochs)
    _, cnn_eval = evaluate_deep_model(cnn, test_loader)
    torch.save(cnn.state_dict(), os.path.join(models_dir, "deep_cnn.pth"))
    print(f"Saved CNN. Inference: {cnn_eval['Inference Time (ms/sample)']:.4f} ms/sample. Size: {cnn_eval['Model Size (MB)']:.4f} MB")
    
    # --- 2. Train CNN-LSTM ---
    print("\n--- Training CNN-LSTM Model ---")
    cnnlstm = CSICNNLSTM(in_channels=180, num_classes=num_classes, hidden_size=64)
    cnnlstm, _ = train_deep_model(cnnlstm, train_loader, val_loader, num_epochs=epochs)
    _, lstm_eval = evaluate_deep_model(cnnlstm, test_loader)
    torch.save(cnnlstm.state_dict(), os.path.join(models_dir, "deep_cnn_lstm.pth"))
    print(f"Saved CNN-LSTM. Inference: {lstm_eval['Inference Time (ms/sample)']:.4f} ms/sample. Size: {lstm_eval['Model Size (MB)']:.4f} MB")
    
    # --- 3. Train Transformer ---
    print("\n--- Training Transformer Model ---")
    transformer = CSITransformer(in_channels=180, num_classes=num_classes, length=320, d_model=64, nhead=4, num_layers=2)
    transformer, _ = train_deep_model(transformer, train_loader, val_loader, num_epochs=epochs)
    _, trans_eval = evaluate_deep_model(transformer, test_loader)
    torch.save(transformer.state_dict(), os.path.join(models_dir, "deep_transformer.pth"))
    print(f"Saved Transformer. Inference: {trans_eval['Inference Time (ms/sample)']:.4f} ms/sample. Size: {trans_eval['Model Size (MB)']:.4f} MB")
    
    print("\nDeep learning model training and evaluation pipeline complete!")

if __name__ == "__main__":
    main()
