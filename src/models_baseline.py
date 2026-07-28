import time
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.svm import SVC
from xgboost import XGBClassifier
from sklearn.metrics import accuracy_score, precision_recall_fscore_support, classification_report

def train_and_evaluate_model(model_name, clf, X_train, y_train, X_test, y_test):
    """
    Fits a classifier, computes execution time, and evaluates on the test set.
    """
    print(f"Training {model_name}...")
    start_time = time.time()
    clf.fit(X_train, y_train)
    train_time = time.time() - start_time
    
    start_time = time.time()
    y_pred = clf.predict(X_test)
    inference_time = (time.time() - start_time) / len(X_test) * 1000 # in milliseconds per sample
    
    # Calculate metrics
    accuracy = accuracy_score(y_test, y_pred)
    precision, recall, f1, _ = precision_recall_fscore_support(y_test, y_pred, average='weighted')
    
    metrics = {
        "Accuracy": accuracy,
        "Precision": precision,
        "Recall": recall,
        "F1-score": f1,
        "Train Time (s)": train_time,
        "Inference Time (ms/sample)": inference_time
    }
    
    print(f"{model_name} Results:")
    print(f"  Accuracy: {accuracy:.4f}")
    print(f"  F1-score: {f1:.4f}")
    print(f"  Train Time: {train_time:.2f} s")
    print(f"  Inference Time: {inference_time:.4f} ms/sample")
    
    return clf, y_pred, metrics

def run_baseline_pipeline(X_train, y_train, X_test, y_test):
    """
    Runs SVM, Random Forest, and XGBoost baselines and returns results.
    """
    results = {}
    models = {
        "Random Forest": RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1),
        "SVM": SVC(kernel='rbf', C=1.0, random_state=42),
        "XGBoost": XGBClassifier(n_estimators=100, learning_rate=0.1, max_depth=6, random_state=42, n_jobs=-1)
    }
    
    for name, clf in models.items():
        fitted_clf, y_pred, metrics = train_and_evaluate_model(name, clf, X_train, y_train, X_test, y_test)
        results[name] = {
            "model": fitted_clf,
            "predictions": y_pred,
            "metrics": metrics
        }
        
    return results
