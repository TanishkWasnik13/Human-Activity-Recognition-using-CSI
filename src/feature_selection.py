import numpy as np
import pandas as pd
from sklearn.feature_selection import mutual_info_classif
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

def select_features_mutual_info(X, y, k=100):
    """
    Select top k features using Mutual Information score.
    """
    scores = mutual_info_classif(X, y, random_state=42)
    top_indices = np.argsort(scores)[::-1][:k]
    return top_indices, scores

def select_features_random_forest(X, y, k=100):
    """
    Select top k features using Random Forest feature importance.
    """
    rf = RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1)
    rf.fit(X, y)
    importances = rf.feature_importances_
    top_indices = np.argsort(importances)[::-1][:k]
    return top_indices, importances

def select_features_lasso(X, y, k=100, C=0.1):
    """
    Select top k features using LASSO (L1 regularization) on Logistic Regression.
    """
    # LASSO is scale-sensitive, so we scale X first
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    
    # L1 penalty for feature sparsity
    lr = LogisticRegression(penalty='l1', solver='liblinear', C=C, random_state=42, max_iter=200)
    lr.fit(X_scaled, y)
    
    # Take absolute sum of coefficients across classes (for multi-class)
    coef_magnitude = np.sum(np.abs(lr.coef_), axis=0)
    
    # Get top k non-zero coefficients
    top_indices = np.argsort(coef_magnitude)[::-1][:k]
    return top_indices, coef_magnitude

def select_features_ensemble(X, y, k=100):
    """
    Select features using an ensemble of Mutual Information, Random Forest, and LASSO.
    Computes average rank across all methods and returns the top k features.
    """
    n_features = X.shape[1]
    
    # 1. Mutual Information Rank
    _, mi_scores = select_features_mutual_info(X, y, k=n_features)
    mi_ranks = np.argsort(np.argsort(mi_scores)[::-1]) # 0 for highest rank, n_features-1 for lowest
    
    # 2. Random Forest Rank
    _, rf_scores = select_features_random_forest(X, y, k=n_features)
    rf_ranks = np.argsort(np.argsort(rf_scores)[::-1])
    
    # 3. LASSO Rank
    _, lasso_scores = select_features_lasso(X, y, k=n_features, C=0.1)
    lasso_ranks = np.argsort(np.argsort(lasso_scores)[::-1])
    
    # Average ranks (lower rank = more important)
    avg_ranks = (mi_ranks + rf_ranks + lasso_ranks) / 3.0
    
    top_indices = np.argsort(avg_ranks)[:k]
    return top_indices, avg_ranks
