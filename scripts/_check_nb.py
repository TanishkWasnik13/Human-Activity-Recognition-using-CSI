import json

nb = json.load(open('notebooks/05_signal_cleaning.ipynb'))
code_cells = [c for c in nb['cells'] if c['cell_type'] == 'code']
print(f"Total code cells: {len(code_cells)}")
for i, c in enumerate(code_cells):
    ec = c.get('execution_count')
    n_out = len(c.get('outputs', []))
    has_img = any(o.get('output_type') == 'display_data' or 'image/png' in o.get('data', {}) for o in c.get('outputs', []))
    print(f"  Cell {i+1}: execution_count={ec}, outputs={n_out}, has_plot={has_img}")
