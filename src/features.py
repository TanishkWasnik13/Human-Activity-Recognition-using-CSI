import numpy as np
import scipy.stats as stats

try:
    import pywt
    HAS_PYWT = True
except ImportError:
    HAS_PYWT = False

def extract_time_domain(x):
    """
    x: 2D array of shape (window_size, n_channels)
    Returns: 1D array of extracted features
    """
    mean = np.mean(x, axis=0)
    median = np.median(x, axis=0)
    var = np.var(x, axis=0)
    std = np.std(x, axis=0)
    rms = np.sqrt(np.mean(x**2, axis=0))
    minimum = np.min(x, axis=0)
    maximum = np.max(x, axis=0)
    amp_range = maximum - minimum
    
    # Skewness and Kurtosis (using scipy stats)
    skew = stats.skew(x, axis=0)
    kurt = stats.kurtosis(x, axis=0)
    
    # Median Absolute Deviation (MAD)
    mad = np.median(np.abs(x - median[np.newaxis, :]), axis=0)
    
    # Concatenate all features
    features = np.hstack([mean, median, var, std, rms, minimum, maximum, amp_range, skew, kurt, mad])
    return features

def extract_frequency_domain(x, fs=100.0):
    """
    x: 2D array of shape (window_size, n_channels)
    Returns: 1D array of frequency-domain features
    """
    window_len = x.shape[0]
    n_channels = x.shape[1]
    
    # Compute FFT
    fft_vals = np.fft.rfft(x, axis=0)
    psd = np.abs(fft_vals)**2
    
    freqs = np.fft.rfftfreq(window_len, 1/fs)
    
    # 1. Dominant Frequency
    dom_freq = freqs[np.argmax(psd, axis=0)]
    
    # 2. Band Power (total power)
    band_power = np.sum(psd, axis=0)
    
    # 3. Spectral Energy
    spec_energy = np.sum(psd, axis=0) / window_len
    
    # 4. Spectral Entropy
    psd_norm = psd / (np.sum(psd, axis=0, keepdims=True) + 1e-12)
    spec_entropy = -np.sum(psd_norm * np.log2(psd_norm + 1e-12), axis=0)
    
    # 5. Spectral Centroid
    spec_centroid = np.sum(freqs[:, np.newaxis] * psd, axis=0) / (np.sum(psd, axis=0) + 1e-12)
    
    features = np.hstack([dom_freq, band_power, spec_energy, spec_entropy, spec_centroid])
    return features

def extract_wavelets(x):
    """
    x: 2D array of shape (window_size, n_channels)
    """
    n_channels = x.shape[1]
    
    if HAS_PYWT:
        energy_feats = []
        entropy_feats = []
        
        for ch in range(n_channels):
            # 3-level decomposition using Daubechies 4
            coeffs = pywt.wavedec(x[:, ch], 'db4', level=3)
            # coeffs contains [cA3, cD3, cD2, cD1]
            
            energies = []
            entropies = []
            for c in coeffs:
                energy = np.sum(c**2)
                energies.append(energy)
                
                # Wavelet entropy
                c_norm = c**2 / (np.sum(c**2) + 1e-12)
                entropy = -np.sum(c_norm * np.log2(c_norm + 1e-12))
                entropies.append(entropy)
                
            energy_feats.extend(energies)
            entropy_feats.extend(entropies)
            
        return np.array(energy_feats + entropy_feats)
    else:
        # Fallback to differences-based detail coefficients if PyWavelets is not available
        # Calculates energy and entropy of successive differenced series (scales 1, 2, 4)
        energy_feats = []
        entropy_feats = []
        
        for step in [1, 2, 4]:
            diffs = x[step:] - x[:-step]
            energy = np.sum(diffs**2, axis=0)
            diffs_norm = diffs**2 / (np.sum(diffs**2, axis=0, keepdims=True) + 1e-12)
            entropy = -np.sum(diffs_norm * np.log2(diffs_norm + 1e-12), axis=0)
            energy_feats.extend(energy)
            entropy_feats.extend(entropy)
            
        return np.array(energy_feats + entropy_feats)

def extract_spatial(amp_window, phase_window):
    """
    Extract spatial features between the 3 antennas (averaged over subcarriers).
    amp_window: 2D array of shape (window_size, 90)
    phase_window: 2D array of shape (window_size, 90)
    """
    # Average amplitude/phase per antenna (each has 30 subcarriers)
    ant1_amp = np.mean(amp_window[:, 0:30], axis=1)
    ant2_amp = np.mean(amp_window[:, 30:60], axis=1)
    ant3_amp = np.mean(amp_window[:, 60:90], axis=1)
    
    ant_amps = np.stack([ant1_amp, ant2_amp, ant3_amp], axis=1) # (window_size, 3)
    
    # Correlation & Covariance matrices between antennas
    cov_mat = np.cov(ant_amps.T) # (3, 3)
    corr_mat = np.corrcoef(ant_amps.T) # (3, 3)
    
    # Extract unique values (upper triangle)
    cov_feats = [cov_mat[0, 1], cov_mat[0, 2], cov_mat[1, 2]]
    corr_feats = [corr_mat[0, 1], corr_mat[0, 2], corr_mat[1, 2]]
    
    # Amplitude Differences (mean over time)
    amp_diff_12 = np.mean(np.abs(ant1_amp - ant2_amp))
    amp_diff_13 = np.mean(np.abs(ant1_amp - ant3_amp))
    amp_diff_23 = np.mean(np.abs(ant2_amp - ant3_amp))
    
    # Phase Differences (mean over time, keeping in [-pi, pi])
    ant1_phase = np.mean(phase_window[:, 0:30], axis=1)
    ant2_phase = np.mean(phase_window[:, 30:60], axis=1)
    ant3_phase = np.mean(phase_window[:, 60:90], axis=1)
    
    phase_diff_12 = np.mean(np.abs(np.arctan2(np.sin(ant1_phase - ant2_phase), np.cos(ant1_phase - ant2_phase))))
    phase_diff_13 = np.mean(np.abs(np.arctan2(np.sin(ant1_phase - ant3_phase), np.cos(ant1_phase - ant3_phase))))
    phase_diff_23 = np.mean(np.abs(np.arctan2(np.sin(ant2_phase - ant3_phase), np.cos(ant2_phase - ant3_phase))))
    
    spatial_features = np.array(
        cov_feats + corr_feats + 
        [amp_diff_12, amp_diff_13, amp_diff_23] + 
        [phase_diff_12, phase_diff_13, phase_diff_23]
    )
    return spatial_features

def extract_pca(amp_window, n_components=5):
    """
    Computes eigenvalues of the channel covariance matrix and explained variance.
    amp_window: 2D array of shape (window_size, 90)
    """
    cov = np.cov(amp_window.T) # (90, 90)
    eigenvalues = np.linalg.eigvalsh(cov) # returns sorted in ascending order
    
    # Get top n_components eigenvalues (from the end of the array)
    top_eigenvalues = eigenvalues[-n_components:][::-1]
    
    # Calculate explained variance ratios
    total_var = np.sum(eigenvalues) + 1e-12
    explained_variance_ratio = top_eigenvalues / total_var
    
    pca_features = np.hstack([top_eigenvalues, explained_variance_ratio])
    return pca_features

def extract_all_features(amp_window, phase_window):
    """
    Extracts all feature types for a single window.
    """
    time_feats = extract_time_domain(amp_window)
    freq_feats = extract_frequency_domain(amp_window)
    wave_feats = extract_wavelets(amp_window)
    spat_feats = extract_spatial(amp_window, phase_window)
    pca_feats = extract_pca(amp_window)
    
    return np.concatenate([time_feats, freq_feats, wave_feats, spat_feats, pca_feats])
