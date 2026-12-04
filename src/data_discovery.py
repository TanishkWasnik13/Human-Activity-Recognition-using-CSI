import os
import re
import pandas as pd
from pathlib import Path

# Filename pattern: E1_S09_C04_A01_T14
FILENAME_PATTERN = re.compile(
    r"E(?P<environment>\d+)_S(?P<subject>\d+)_C(?P<configuration>\d+)_A(?P<activity>\d+)_T(?P<trial>\d+)\.csv$"
)

def parse_filename(filepath):
    """
    Parse a filename to extract Environment, Subject, Configuration, Activity, and Trial.
    """
    filename = os.path.basename(filepath)
    match = FILENAME_PATTERN.search(filename)
    if match:
        data = match.groupdict()
        # Convert all group values to integers for easy numerical queries/sorting
        return {k: int(v) for k, v in data.items()}
    return None

def discover_dataset(root_dir):
    """
    Recursively discover all CSI CSV files and compile their metadata.
    """
    root_path = Path(root_dir)
    records = []
    
    for path, _, files in os.walk(root_path):
        for file in files:
            if file.endswith(".csv"):
                full_path = os.path.join(path, file)
                meta = parse_filename(full_path)
                if meta:
                    meta["file_path"] = os.path.relpath(full_path, start=root_path.parent.parent)
                    meta["file_size_bytes"] = os.path.getsize(full_path)
                    records.append(meta)
                    
    df = pd.DataFrame(records)
    if not df.empty:
        # Sort files chronologically and subject-wise for a neat index
        df = df.sort_values(by=["environment", "subject", "configuration", "activity", "trial"]).reset_index(drop=True)
    return df
