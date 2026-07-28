import time
import os
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
import numpy as np

# 1. Custom Dataset
class CSIDataset(Dataset):
    """
    Custom PyTorch Dataset for windowed CSI data.
    Optionally stacks Amplitude and Phase to create a 180-channel representation.
    """
    def __init__(self, amplitude_windows, phase_windows, labels, use_phase=True):
        self.amplitudes = amplitude_windows
        self.phases = phase_windows
        # Target label: Activity is index 3 in [env, sub, config, act, trial]
        # In classification, labels must be 0-indexed (e.g., if activities are 1..N, we map to 0..N-1)
        self.labels = np.asarray(labels[:, 3], dtype=np.int64)
        
        # Determine unique activities and map them to 0-indexed
        unique_labels = sorted(np.unique(self.labels))
        self.label_map = {l: i for i, l in enumerate(unique_labels)}
        self.mapped_labels = np.array([self.label_map[l] for l in self.labels])
        
        self.use_phase = use_phase
        
    def __len__(self):
        return len(self.labels)
        
    def __getitem__(self, idx):
        amp = np.asarray(self.amplitudes[idx], dtype=np.float32) # (320, 90)
        
        if self.use_phase:
            phase = np.asarray(self.phases[idx], dtype=np.float32) # (320, 90)
            # Stack along channels to get (320, 180)
            data = np.concatenate([amp, phase], axis=1) # (320, 180)
        else:
            data = amp # (320, 90)
            
        # PyTorch expects channel first: (channels, length) -> (180, 320)
        data = np.transpose(data, (1, 0))
        
        label = self.mapped_labels[idx]
        return torch.from_numpy(np.ascontiguousarray(data)), torch.tensor(label)

# 2. CNN Model
class CSICNN(nn.Module):
    def __init__(self, in_channels=180, num_classes=6, length=320):
        super(CSICNN, self).__init__()
        self.conv = nn.Sequential(
            nn.Conv1d(in_channels, 64, kernel_size=5, padding=2),
            nn.BatchNorm1d(64),
            nn.ReLU(),
            nn.MaxPool1d(2), # -> 160
            
            nn.Conv1d(64, 128, kernel_size=5, padding=2),
            nn.BatchNorm1d(128),
            nn.ReLU(),
            nn.MaxPool1d(2), # -> 80
            
            nn.Conv1d(128, 256, kernel_size=5, padding=2),
            nn.BatchNorm1d(256),
            nn.ReLU(),
            nn.AdaptiveAvgPool1d(1) # -> 1
        )
        self.fc = nn.Linear(256, num_classes)
        
    def forward(self, x):
        features = self.conv(x) # (batch, 256, 1)
        features = features.squeeze(-1) # (batch, 256)
        out = self.fc(features)
        return out

# 3. CNN-LSTM Model
class CSICNNLSTM(nn.Module):
    def __init__(self, in_channels=180, num_classes=6, hidden_size=64):
        super(CSICNNLSTM, self).__init__()
        self.conv = nn.Sequential(
            nn.Conv1d(in_channels, 64, kernel_size=5, padding=2),
            nn.BatchNorm1d(64),
            nn.ReLU(),
            nn.MaxPool1d(2) # -> 160
        )
        self.lstm = nn.LSTM(
            input_size=64,
            hidden_size=hidden_size,
            num_layers=1,
            batch_first=True,
            bidirectional=True
        )
        self.fc = nn.Linear(hidden_size * 2, num_classes)
        
    def forward(self, x):
        # x is (batch, channels, length)
        conv_out = self.conv(x) # (batch, 64, 160)
        # Transpose to (batch, length, channels) for LSTM
        lstm_in = conv_out.transpose(1, 2) # (batch, 160, 64)
        lstm_out, _ = self.lstm(lstm_in) # (batch, 160, hidden_size * 2)
        
        # Extract last hidden state
        last_hidden = lstm_out[:, -1, :] # (batch, hidden_size * 2)
        out = self.fc(last_hidden)
        return out

# 4. Transformer Model
class CSITransformer(nn.Module):
    def __init__(self, in_channels=180, num_classes=6, length=320, d_model=64, nhead=4, num_layers=2):
        super(CSITransformer, self).__init__()
        # Project channel dimensions (e.g. 180) to d_model space
        self.input_projection = nn.Linear(in_channels, d_model)
        
        # Positional Encoding
        self.pos_encoder = nn.Parameter(torch.randn(1, length, d_model))
        
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=d_model,
            nhead=nhead,
            dim_feedforward=128,
            dropout=0.1,
            batch_first=True
        )
        self.transformer_encoder = nn.TransformerEncoder(encoder_layer, num_layers=num_layers)
        self.fc = nn.Linear(d_model, num_classes)
        
    def forward(self, x):
        # x input is (batch, channels, length)
        # Transpose to (batch, length, channels)
        x = x.transpose(1, 2) # (batch, 320, 180)
        x = self.input_projection(x) # (batch, 320, d_model)
        x = x + self.pos_encoder[:, :x.size(1), :] # Add position encoding
        
        feat = self.transformer_encoder(x) # (batch, 320, d_model)
        # Global average pooling over time steps (axis 1)
        feat_mean = torch.mean(feat, dim=1) # (batch, d_model)
        out = self.fc(feat_mean)
        return out

# Model parameter counter
def count_parameters(model):
    return sum(p.numel() for p in model.parameters() if p.requires_grad)

# Training loop
def train_deep_model(model, train_loader, val_loader, num_epochs=10, lr=0.001):
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = model.to(device)
    
    history = {"train_loss": [], "val_loss": [], "val_acc": []}
    
    for epoch in range(num_epochs):
        model.train()
        train_loss = 0.0
        for data, labels in train_loader:
            data, labels = data.to(device), labels.to(device)
            optimizer.zero_grad()
            outputs = model(data)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()
            train_loss += loss.item() * data.size(0)
            
        train_loss /= len(train_loader.dataset)
        
        # Validation
        model.eval()
        val_loss = 0.0
        correct = 0
        with torch.no_grad():
            for data, labels in val_loader:
                data, labels = data.to(device), labels.to(device)
                outputs = model(data)
                loss = criterion(outputs, labels)
                val_loss += loss.item() * data.size(0)
                preds = torch.argmax(outputs, dim=1)
                correct += torch.sum(preds == labels).item()
                
        val_loss /= len(val_loader.dataset)
        val_acc = correct / len(val_loader.dataset)
        
        history["train_loss"].append(train_loss)
        history["val_loss"].append(val_loss)
        history["val_acc"].append(val_acc)
        
        print(f"Epoch {epoch+1:02d}/{num_epochs:02d} | Train Loss: {train_loss:.4f} | Val Loss: {val_loss:.4f} | Val Acc: {val_acc:.4f}")
        
    return model, history

def evaluate_deep_model(model, test_loader):
    """
    Evaluates PyTorch model on test set, computing accuracy, predictions, and benchmark timings.
    """
    model.eval()
    device = torch.device("cpu") # Run on CPU for standardized benchmark
    model = model.to(device)
    
    y_preds = []
    y_trues = []
    
    start_time = time.time()
    with torch.no_grad():
        for data, labels in test_loader:
            data = data.to(device)
            outputs = model(data)
            preds = torch.argmax(outputs, dim=1)
            y_preds.extend(preds.numpy())
            y_trues.extend(labels.numpy())
            
    total_time = time.time() - start_time
    inference_time = (total_time / len(test_loader.dataset)) * 1000 # in ms/sample
    
    y_preds = np.array(y_preds)
    y_trues = np.array(y_trues)
    
    accuracy = np.mean(y_preds == y_trues)
    
    # Calculate size in MB
    param_count = count_parameters(model)
    # Estimate size in MB (float32 is 4 bytes)
    model_size_mb = (param_count * 4) / (1024**2)
    
    return y_preds, {
        "Accuracy": accuracy,
        "Inference Time (ms/sample)": inference_time,
        "Parameter Count": param_count,
        "Model Size (MB)": model_size_mb
    }
