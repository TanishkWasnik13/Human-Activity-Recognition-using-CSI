import numpy as np
import pandas as pd
from scipy.signal import butter, filtfilt
import scipy.ndimage as ndimage

def hampel_filter(data_array, window_size=7, n_sigmas=3):
    """
    Highly optimized vectorized Hampel Filter using SciPy median filter.
    Works on a 2D numpy array of shape (num_packets, num_channels).
    """
    # Filter along axis 0 (packets) with window_size, and axis 1 (channels) with size 1
    rolling_median = ndimage.median_filter(data_array, size=(window_size, 1), mode='reflect')
    
    # Compute Median Absolute Deviation (MAD)
    abs_deviation = np.abs(data_array - rolling_median)
    rolling_mad = ndimage.median_filter(abs_deviation, size=(window_size, 1), mode='reflect')
    
    threshold = n_sigmas * 1.4826 * rolling_mad
    outlier_mask = abs_deviation > threshold
    
    # Replace outliers with rolling median
    cleaned_data = np.where(outlier_mask, rolling_median, data_array)
    return cleaned_data

def butterworth_lowpass_filter(data_array, cutoff_hz=10.0, fs_hz=100.0, order=3):
    """
    Butterworth low-pass zero-phase filter (filtfilt) applied along the time axis (axis=0).
    Works on a 2D numpy array of shape (num_packets, num_channels).
    """
    nyq = 0.5 * fs_hz
    normal_cutoff = cutoff_hz / nyq
    
    # Ensure cutoff doesn't exceed Nyquist limit
    if normal_cutoff >= 1.0:
        normal_cutoff = 0.99
        
    b, a = butter(order, normal_cutoff, btype='low', analog=False)
    # Apply filtfilt along time axis (axis=0)
    cleaned_data = filtfilt(b, a, data_array, axis=0)
    return cleaned_data

def sanitize_phase(phase_array, subcarrier_indices=None):
    """
    Vectorized Linear Phase Sanitization (removes SFO, CFO, and packet detection delay).
    Applies unwrapping and linear fitting of phase against subcarrier indices.
    
    Input:
        phase_array: 2D numpy array of shape (num_packets, 90)
        subcarrier_indices: optional 1D array of shape (30,) representing subcarrier indices.
                            Defaults to Intel 5300 20MHz physical subcarrier spacing.
    """
    if subcarrier_indices is None:
        # Physical subcarrier indices for Intel 5300 CSI Tool (30 subcarriers)
        subcarrier_indices = np.array([
            -28, -26, -24, -22, -20, -18, -16, -14, -12, -10, 
             -8,  -6,  -4,  -2,  -1,   1,   3,   5,   7,   9, 
             11,  13,  15,  17,  19,  21,  23,  25,  27,  28
        ])
        
    num_packets = phase_array.shape[0]
    num_channels = phase_array.shape[1]
    
    # Assume 30 subcarriers per antenna. We split columns into groups of 30.
    num_antennas = num_channels // 30
    sanitized_phase = np.zeros_like(phase_array)
    
    k = subcarrier_indices
    k_mean = np.mean(k)
    k_diff = k - k_mean
    k_diff_var = np.sum(k_diff ** 2)
    
    for ant in range(num_antennas):
        # Extract 30 columns corresponding to this antenna pair
        col_start = ant * 30
        col_end = col_start + 30
        y = phase_array[:, col_start:col_end] # shape (num_packets, 30)
        
        # 1. Unwrap phase across subcarriers (axis=1)
        y_unwrapped = np.unwrap(y, axis=1)
        
        # 2. Linear fit: y = a*k + b
        # Vectorized calculation of slope 'a' and intercept 'b' per packet
        y_mean = np.mean(y_unwrapped, axis=1, keepdims=True) # (num_packets, 1)
        
        # Dot product of y_unwrapped with k_diff along axis 1
        a = (y_unwrapped @ k_diff) / k_diff_var # shape (num_packets,)
        a = a[:, np.newaxis] # shape (num_packets, 1)
        
        b = y_mean - a * k_mean # shape (num_packets, 1)
        
        # 3. Sanitize: subtract linear fit
        sanitized_phase[:, col_start:col_end] = y_unwrapped - (a * k) - b
        
    return sanitized_phase
