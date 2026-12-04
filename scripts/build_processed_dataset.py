import os
import sys
import pandas as pd
import numpy as np
from numpy.lib.format import open_memmap
from sklearn.preprocessing import StandardScaler
from concurrent.futures import ProcessPoolExecutor

# Ensure the root and src directories are in python path
sys.path.append(os.path.abspath("."))
sys.path.append(os.path.abspath("src"))

from src.data_discovery import parse_filename
from src.csi_parsing import parse_csi_dataframe, compute_amplitude, compute_phase
from src.cleaning import hampel_filter, butterworth_lowpass_filter, sanitize_phase
from src.preprocessing import check_packet_quality, segment_windows, subject_wise_split

def process_single_file(file_info):
    """
    Process a single trial file:
    1. Read and parse CSI.
    2. Apply cleaning (Hampel, Butterworth, Phase Sanitization).
    3. Run packet quality check.
    4. Segment into sliding windows.
    """
    filepath = file_info["absolute_path"]
    
    # Extract labels from filename
    labels = parse_filename(filepath)
    if labels is None:
        return None
        
    try:
        # Load and parse CSI
        df = pd.read_csv(filepath)
        metadata_df, complex_csi, _ = parse_csi_dataframe(df)
        
        raw_amp = compute_amplitude(complex_csi)
        raw_phase = compute_phase(complex_csi)
        
        # 1. Hampel filter to remove spikes
        hamp_amp = hampel_filter(raw_amp, window_size=7, n_sigmas=3)
        
        # 2. Butterworth filter to smooth noise
        clean_amp = butterworth_lowpass_filter(hamp_amp, cutoff_hz=5.0, fs_hz=100.0, order=3)
        
        # 3. Phase sanitization to remove CFO/SFO offsets
        clean_phase = sanitize_phase(raw_phase)
        
        # 4. Packet quality check
        clean_amp, clean_phase, clean_meta = check_packet_quality(clean_amp, clean_phase, metadata_df)
        
        # 5. Window segmentation (320 packets, 50% overlap)
        amp_wins, phase_wins, win_labels = segment_windows(clean_amp, clean_phase, labels, window_size=320, overlap_pct=50)
        
        if len(amp_wins) == 0:
            return None
            
        return {
            "amp_windows": amp_wins.astype(np.float32),
            "phase_windows": phase_wins.astype(np.float32),
            "labels": win_labels
        }
    except Exception as e:
        # Silently skip bad files
        return None

def main():
    print("=== WiFi CSI Dataset Preprocessing Pipeline (Memory-Mapped Streams) ===")
    
    inventory_path = "data/metadata/dataset_inventory.csv"
    if not os.path.exists(inventory_path):
        print("Dataset inventory.csv not found! Run Phase 1 first.")
        sys.exit(1)
        
    inventory_df = pd.read_csv(inventory_path)
    print(f"Loaded inventory of {len(inventory_df)} files.")
    
    # Subject-wise splits
    train_subs, val_subs, test_subs = subject_wise_split(inventory_df)
    print(f"Subject splits:\n  Train: {train_subs}\n  Val:   {val_subs}\n  Test:  {test_subs}")
    
    subjects = sorted(inventory_df["subject"].unique())
    temp_dir = "data/processed/temp"
    os.makedirs(temp_dir, exist_ok=True)
    
    # Process each subject individually to keep memory footprint low
    for sub in subjects:
        temp_path = os.path.join(temp_dir, f"subject_{sub}.npz")
        
        # Skip if subject cache file already exists from a previous partially completed run!
        if os.path.exists(temp_path) and os.path.getsize(temp_path) > 1024**2:
            print(f"Subject {sub} cache already exists. Skipping.")
            continue
            
        sub_df = inventory_df[inventory_df["subject"] == sub]
        print(f"Processing Subject {sub} ({len(sub_df)} files)...")
        
        file_tasks = []
        for _, row in sub_df.iterrows():
            file_tasks.append({
                "file_path": row["file_path"],
                "absolute_path": os.path.join(".", "data", row["file_path"])
            })
            
        # Process this subject's files in parallel
        with ProcessPoolExecutor() as executor:
            results = list(executor.map(process_single_file, file_tasks))
            
        processed_results = [r for r in results if r is not None]
        
        if len(processed_results) == 0:
            print(f"  Warning: No windows extracted for Subject {sub}")
            continue
            
        # Concatenate windows for this subject
        amp_list = [res["amp_windows"] for res in processed_results]
        phase_list = [res["phase_windows"] for res in processed_results]
        
        # Flatten label lists
        lbl_list = []
        for res in processed_results:
            lbls = res["labels"]
            lbls_array = np.array([[l["environment"], l["subject"], l["configuration"], l["activity"], l["trial"]] for l in lbls])
            lbl_list.append(lbls_array)
            
        sub_amps = np.concatenate(amp_list, axis=0)
        sub_phases = np.concatenate(phase_list, axis=0)
        sub_lbls = np.concatenate(lbl_list, axis=0)
        
        np.savez_compressed(temp_path, amp=sub_amps, phase=sub_phases, label=sub_lbls)
        print(f"  Saved Subject {sub} cache ({sub_amps.shape[0]} windows) to {temp_path}")
        
    print("\nAll subjects processed. Fitting StandardScaler incrementally on Train split...")
    
    # Fit StandardScaler incrementally over Train subjects
    scaler = StandardScaler()
    for sub in train_subs:
        path = os.path.join(temp_dir, f"subject_{sub}.npz")
        if os.path.exists(path):
            with np.load(path) as data:
                sub_amp = data["amp"] # (n_windows, 320, 90)
                flat_amp = sub_amp.reshape(-1, 90)
                scaler.partial_fit(flat_amp)
                
    print("StandardScaler fitted successfully.")
    
    # Define outputs directory
    processed_dir = "data/processed"
    amp_dir = os.path.join(processed_dir, "amplitude")
    phase_dir = os.path.join(processed_dir, "phase")
    labels_dir = os.path.join(processed_dir, "labels")
    for d in [amp_dir, phase_dir, labels_dir]:
        os.makedirs(d, exist_ok=True)
        
    # Helper to stream and write splits to memmapped files
    def build_and_save_split(subs_list, split_name):
        print(f"\nBuilding memory-mapped files for {split_name} split...")
        
        # 1. Count total windows in the split
        total_windows = 0
        for sub in subs_list:
            path = os.path.join(temp_dir, f"subject_{sub}.npz")
            if os.path.exists(path):
                with np.load(path) as data:
                    total_windows += data["amp"].shape[0]
                    
        print(f"  Total windows: {total_windows}")
        
        if total_windows == 0:
            return
            
        # 2. Create memory-mapped .npy files
        amp_mmap_path = os.path.join(amp_dir, f"X_{split_name}.npy")
        phase_mmap_path = os.path.join(phase_dir, f"X_{split_name}.npy")
        labels_mmap_path = os.path.join(labels_dir, f"y_{split_name}.npy")
        
        X_amp_mmap = open_memmap(amp_mmap_path, mode='w+', dtype='float32', shape=(total_windows, 320, 90))
        X_phase_mmap = open_memmap(phase_mmap_path, mode='w+', dtype='float32', shape=(total_windows, 320, 90))
        y_mmap = open_memmap(labels_mmap_path, mode='w+', dtype='int64', shape=(total_windows, 5))
        
        # 3. Write subject-by-subject
        write_idx = 0
        for sub in subs_list:
            path = os.path.join(temp_dir, f"subject_{sub}.npz")
            if os.path.exists(path):
                with np.load(path) as data:
                    sub_amp = data["amp"]
                    sub_phase = data["phase"]
                    sub_label = data["label"]
                    n_wins = sub_amp.shape[0]
                    
                    # Scale amplitude
                    flat_amp = sub_amp.reshape(-1, 90)
                    scaled_flat_amp = scaler.transform(flat_amp)
                    scaled_sub_amp = scaled_flat_amp.reshape(sub_amp.shape)
                    
                    # Write to memmap
                    end_idx = write_idx + n_wins
                    X_amp_mmap[write_idx:end_idx] = scaled_sub_amp
                    X_phase_mmap[write_idx:end_idx] = sub_phase
                    y_mmap[write_idx:end_idx] = sub_label
                    
                    X_amp_mmap.flush()
                    X_phase_mmap.flush()
                    y_mmap.flush()
                    
                    write_idx = end_idx
                    
        print(f"  Successfully saved {split_name} memmap files.")
        
    build_and_save_split(train_subs, "train")
    build_and_save_split(val_subs, "val")
    build_and_save_split(test_subs, "test")
    
    # Clean up temp directory
    print("\nCleaning up cache files...")
    for sub in subjects:
        path = os.path.join(temp_dir, f"subject_{sub}.npz")
        if os.path.exists(path):
            os.remove(path)
    try:
        os.rmdir(temp_dir)
    except:
        pass
        
    # Delete test mmap file if exists
    if os.path.exists("test_mmap.npy"):
        os.remove("test_mmap.npy")
        
    print("Dataset generation complete! All files saved successfully.")

if __name__ == "__main__":
    main()
