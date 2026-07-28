import numpy as np
import pandas as pd

def parse_csi_dataframe(df):
    """
    Separate metadata columns from the 90 CSI columns, parse CSI columns 
    into a complex numpy array, and return (metadata_df, complex_csi, csi_col_names).
    """
    # 1. Identify CSI columns vs metadata columns
    csi_cols = [col for col in df.columns if col.startswith("csi_")]
    meta_cols = [col for col in df.columns if not col.startswith("csi_")]
    
    # 2. Extract metadata
    metadata_df = df[meta_cols].copy()
    
    # 3. Parse CSI columns using vectorized NumPy string operations
    csi_strings = df[csi_cols].values.astype(str)
    clean_strings = np.char.replace(csi_strings, "+-", "-")
    clean_strings = np.char.replace(clean_strings, "i", "j")
    complex_csi = clean_strings.astype(np.complex128)
    
    return metadata_df, complex_csi, csi_cols

def compute_amplitude(complex_csi):
    """
    Compute Amplitude of CSI.
    """
    return np.abs(complex_csi)

def compute_phase(complex_csi):
    """
    Compute Phase of CSI (in radians).
    """
    return np.angle(complex_csi)
