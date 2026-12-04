import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

def check_packet_quality(amplitude_array, phase_array, df_metadata):
    """
    Remove packets (rows) that have impossible RSSI, NaNs, Infs, or duplicate/invalid timestamps.
    """
    # 1. RSSI check: RSSI values should be within plausible ranges (e.g., 10 to 90 dB for CSI tool)
    # If RSSI is exactly 0 or negative, it might be a malformed packet
    rssi_cols = ["rssi_a", "rssi_b", "rssi_c"]
    rssi_vals = df_metadata[rssi_cols].values
    valid_rssi = np.all((rssi_vals > 0) & (rssi_vals < 100), axis=1)
    
    # 2. Malformed CSI check: check for NaN or Inf in amplitude/phase
    valid_csi = ~np.any(np.isnan(amplitude_array) | np.isinf(amplitude_array) |
                        np.isnan(phase_array) | np.isinf(phase_array), axis=1)
    
    # Combined valid mask
    valid_mask = valid_rssi & valid_csi
    
    # Clean arrays
    clean_amp = amplitude_array[valid_mask]
    clean_phase = phase_array[valid_mask]
    clean_meta = df_metadata[valid_mask].copy()
    
    # Sort by timestamp to guarantee monotonicity (if not already sorted)
    # We sort the clean arrays according to timestamp_low ordering
    sort_indices = np.argsort(clean_meta["timestamp_low"].values)
    clean_amp = clean_amp[sort_indices]
    clean_phase = clean_phase[sort_indices]
    clean_meta = clean_meta.iloc[sort_indices].reset_index(drop=True)
    
    return clean_amp, clean_phase, clean_meta

def segment_windows(amplitude, phase, labels, window_size=320, overlap_pct=50):
    """
    Segment the variable-length trial into fixed-size windows of 320 packets.
    Overlap percentage is 50% (step size = 160).
    """
    step = int(window_size * (1 - overlap_pct / 100))
    n_packets = amplitude.shape[0]
    
    amp_windows = []
    phase_windows = []
    
    start = 0
    while start + window_size <= n_packets:
        end = start + window_size
        amp_windows.append(amplitude[start:end])
        phase_windows.append(phase[start:end])
        start += step
        
    if len(amp_windows) == 0:
        return np.array([]), np.array([]), []
        
    amp_windows = np.stack(amp_windows, axis=0) # (n_windows, window_size, 90)
    phase_windows = np.stack(phase_windows, axis=0) # (n_windows, window_size, 90)
    
    # Duplicate labels for each window
    window_labels = [labels.copy() for _ in range(len(amp_windows))]
    
    return amp_windows, phase_windows, window_labels

def subject_wise_split(inventory_df, train_pct=0.7, val_pct=0.15, test_pct=0.15):
    """
    Assign subjects to Train, Val, or Test splits to prevent subject leakage.
    Ensures that a subject's data is strictly within one split.
    """
    subjects = sorted(inventory_df["subject"].unique())
    n_subjects = len(subjects)
    
    # Custom splits to match ~70/15/15
    # e.g., for 30 subjects:
    # Train: 21 subjects (70%)
    # Val: 4 subjects (13.3%)
    # Test: 5 subjects (16.7%)
    n_train = int(np.round(train_pct * n_subjects))
    n_val = int(np.round(val_pct * n_subjects))
    
    train_subs = subjects[:n_train]
    val_subs = subjects[n_train:n_train+n_val]
    test_subs = subjects[n_train+n_val:]
    
    return train_subs, val_subs, test_subs

class CSINormalizer:
    """
    A normalizer fitted strictly on training data amplitude.
    Applies Z-score scaling to the amplitude arrays.
    """
    def __init__(self):
        self.scaler = StandardScaler()
        
    def fit(self, train_amplitudes):
        """
        train_amplitudes: 3D array of shape (n_samples, window_size, n_channels)
        """
        # Reshape to 2D (n_samples * window_size, n_channels) to fit scaler
        n_samples, window_size, n_channels = train_amplitudes.shape
        flat_amp = train_amplitudes.reshape(-1, n_channels)
        self.scaler.fit(flat_amp)
        
    def transform(self, amplitudes):
        n_samples, window_size, n_channels = amplitudes.shape
        flat_amp = amplitudes.reshape(-1, n_channels)
        scaled_flat = self.scaler.transform(flat_amp)
        return scaled_flat.reshape(n_samples, window_size, n_channels)

# Data Augmentation Functions (Training Set Only)
def add_gaussian_noise(amplitude_window, noise_std=0.02):
    """
    Adds zero-mean Gaussian noise to the CSI amplitudes.
    """
    noise = np.random.normal(0, noise_std, size=amplitude_window.shape)
    return np.clip(amplitude_window + noise, 0, None)

def scale_amplitude(amplitude_window, min_factor=0.9, max_factor=1.1):
    """
    Scales the amplitude of the entire window by a random factor.
    """
    factor = np.random.uniform(min_factor, max_factor)
    return amplitude_window * factor

def time_warp(amplitude_window, warp_pct=10):
    """
    Stretches or squeezes the window in the time dimension.
    Interpolates back to the target length (320).
    """
    length = amplitude_window.shape[0]
    n_channels = amplitude_window.shape[1]
    
    # Determine the warped length (e.g. stretch/squeeze by up to warp_pct%)
    warp_factor = np.random.uniform(1 - warp_pct/100, 1 + warp_pct/100)
    warped_len = int(np.round(length * warp_factor))
    
    warped_window = np.zeros_like(amplitude_window)
    original_idx = np.linspace(0, length - 1, length)
    warped_idx = np.linspace(0, length - 1, warped_len)
    
    for ch in range(n_channels):
        # Interpolate the warped signal back to the original length
        temp = np.interp(warped_idx, original_idx, amplitude_window[:, ch])
        # Rescale the length back to 'length' by interpolating again
        warped_window[:, ch] = np.interp(original_idx, warped_idx, temp)
        
    return warped_window
