import os
import pandas as pd
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from tqdm import tqdm

def audit_single_file(file_info):
    """
    Audits a single CSV file and extracts key metadata characteristics.
    """
    rel_path = file_info["file_path"]
    full_path = file_info["absolute_path"]
    file_size = file_info["file_size_bytes"]
    
    result = {
        "file_path": rel_path,
        "file_size_bytes": file_size,
        "rows": 0,
        "columns": 0,
        "missing_values": 0,
        "duplicate_rows": 0,
        "status": "OK",
        "ntx_constant": True,
        "nrx_constant": True,
        "agc_constant": True,
        "noise_constant": True,
        "rssi_a_varies": False,
        "rssi_b_varies": False,
        "rssi_c_varies": False,
        "timestamp_monotonic": True
    }
    
    try:
        df = pd.read_csv(full_path)
        
        result["rows"] = df.shape[0]
        result["columns"] = df.shape[1]
        result["missing_values"] = int(df.isnull().sum().sum())
        result["duplicate_rows"] = int(df.duplicated().sum())
        
        # Check metadata constraints if columns exist
        meta_cols = ["timestamp_low", "Nrx", "Ntx", "rssi_a", "rssi_b", "rssi_c", "noise", "agc"]
        for col in meta_cols:
            if col not in df.columns:
                result["status"] = f"Missing column: {col}"
                return result
                
        # Ntx, Nrx, AGC, Noise constancy
        result["ntx_constant"] = bool(df["Ntx"].nunique() == 1)
        result["nrx_constant"] = bool(df["Nrx"].nunique() == 1)
        result["agc_constant"] = bool(df["agc"].nunique() == 1)
        result["noise_constant"] = bool(df["noise"].nunique() == 1)
        
        # RSSI variance (min != max)
        result["rssi_a_varies"] = bool(df["rssi_a"].nunique() > 1)
        result["rssi_b_varies"] = bool(df["rssi_b"].nunique() > 1)
        result["rssi_c_varies"] = bool(df["rssi_c"].nunique() > 1)
        
        # Timestamp monotonicity (check if strictly increasing or non-decreasing)
        # Note: sometimes timestamp wraps around or has slight jitter; we check if it is non-decreasing.
        result["timestamp_monotonic"] = bool(df["timestamp_low"].is_monotonic_increasing)
        
    except Exception as e:
        result["status"] = f"Read error: {str(e)}"
        
    return result

def run_audit(inventory_df, root_dir, max_workers=None):
    """
    Run audit on all files in the inventory dataframe.
    """
    file_tasks = []
    for _, row in inventory_df.iterrows():
        file_tasks.append({
            "file_path": row["file_path"],
            "absolute_path": os.path.join(root_dir, "..", "..", row["file_path"]),
            "file_size_bytes": row["file_size_bytes"]
        })
        
    audit_results = []
    
    # Run using ProcessPoolExecutor for CPU concurrency
    with ProcessPoolExecutor(max_workers=max_workers) as executor:
        # Use tqdm to show progress bar
        results = list(tqdm(executor.map(audit_single_file, file_tasks), total=len(file_tasks), desc="Auditing files"))
        
    return pd.DataFrame(results)
