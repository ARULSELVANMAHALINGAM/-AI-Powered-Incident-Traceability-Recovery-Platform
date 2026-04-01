"""
Enterprise ML Root Cause Prediction Engine
==========================================
Uses RandomForest Classifier trained on historical incident-commit data
to predict P(commit caused incident) for real-time blame scoring.

Training Pipeline:
  CSV Dataset (500 rows) → Feature Engineering → RandomForest → Trained Model (.pkl)

Runtime Pipeline:
  Live Incident + Commits → Feature Generation → Model.predict_proba() → Blame Score
"""

import os
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
import pickle
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent  # project root (SreeSakthi_ITCT)
DATASET_PATH = BASE_DIR / "incident_commit_dataset_500_rows.csv"
MODEL_DIR = Path(__file__).resolve().parent / "trained_model"
MODEL_PATH = MODEL_DIR / "root_cause_model.pkl"
REPORT_PATH = MODEL_DIR / "training_report.txt"

def train_model():
    """
    Full training pipeline:
    1. Load CSV
    2. Feature engineering
    3. Train/Test split (80/20)
    4. Train RandomForest
    5. Evaluate
    6. Save model to .pkl
    """
    print("=" * 60)
    print("  ENTERPRISE ML ROOT CAUSE MODEL - TRAINING PIPELINE")
    print("=" * 60)
    
    # 1. Load dataset
    print(f"\n[1/6] Loading dataset from: {DATASET_PATH}")
    df = pd.read_csv(DATASET_PATH)
    print(f"      Loaded {len(df)} rows x {len(df.columns)} columns")
    
    # 2. Feature Engineering
    print("\n[2/6] Engineering ML features...")
    
    # Encode error_type as numeric categories
    error_type_map = {t: i for i, t in enumerate(df['error_type'].unique())}
    df['error_type_encoded'] = df['error_type'].map(error_type_map)
    
    # Encode severity as numeric
    severity_map = {'low': 0, 'medium': 1, 'high': 2, 'critical': 3}
    df['severity_encoded'] = df['severity'].map(severity_map)
    
    # Encode service as numeric categories
    service_map = {s: i for i, s in enumerate(df['service'].unique())}
    df['service_encoded'] = df['service'].map(service_map)
    
    # Compute commit_recency_score (inverse of time — closer = higher score)
    max_time = df['time_between_commit_and_incident_hr'].max()
    df['commit_recency_score'] = 1.0 - (df['time_between_commit_and_incident_hr'] / max_time)
    
    # Compute commit_complexity (normalized lines_changed)
    max_lines = df['lines_changed'].max()
    df['commit_complexity'] = df['lines_changed'] / max_lines
    
    # 3. Select features and label
    feature_columns = [
        'commit_file_overlap',      # Does commit touch the error file?
        'service_match',            # Does commit belong to the same service?
        'time_between_commit_and_incident_hr',  # Raw time difference
        'commit_recency_score',     # Engineered: closer = higher
        'lines_changed',            # Raw lines changed
        'commit_complexity',        # Engineered: normalized complexity
        'error_type_encoded',       # Categorical: error type
        'severity_encoded',         # Categorical: severity level
        'service_encoded',          # Categorical: service
        'users_affected',           # Impact metric
    ]
    
    X = df[feature_columns]
    y = df['is_root_cause']
    
    print(f"      Features: {feature_columns}")
    print(f"      Label distribution: True={y.sum()}, False={len(y) - y.sum()}")
    
    # 4. Train/Test Split
    print("\n[3/6] Splitting data (80% train / 20% test)...")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    print(f"      Train: {len(X_train)} rows | Test: {len(X_test)} rows")
    
    # 5. Train RandomForest
    print("\n[4/6] Training RandomForest Classifier...")
    model = RandomForestClassifier(
        n_estimators=100,
        max_depth=10,
        min_samples_split=5,
        min_samples_leaf=2,
        random_state=42,
        class_weight='balanced'   # Handle class imbalance
    )
    model.fit(X_train, y_train)
    print("      Training complete!")
    
    # 6. Evaluate
    print("\n[5/6] Evaluating model performance...")
    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test)
    
    accuracy = accuracy_score(y_test, y_pred)
    report = classification_report(y_test, y_pred, target_names=['Not Root Cause', 'Root Cause'])
    
    print(f"\n      Accuracy: {accuracy:.4f} ({accuracy * 100:.1f}%)")
    print(f"\n{report}")
    
    # Feature importance
    importances = model.feature_importances_
    feature_importance = sorted(zip(feature_columns, importances), key=lambda x: x[1], reverse=True)
    print("\n      Feature Importance Ranking:")
    for fname, fimp in feature_importance:
        bar = "█" * int(fimp * 50)
        print(f"        {fname:45s} {fimp:.4f} {bar}")
    
    # 7. Save model
    print(f"\n[6/6] Saving trained model to: {MODEL_PATH}")
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    
    with open(MODEL_PATH, 'wb') as f:
        pickle.dump({
            'model': model,
            'feature_columns': feature_columns,
            'error_type_map': error_type_map,
            'severity_map': severity_map,
            'service_map': service_map,
            'max_time': max_time,
            'max_lines': max_lines,
            'accuracy': accuracy,
        }, f)
    
    # Save report
    with open(REPORT_PATH, 'w') as f:
        f.write("ENTERPRISE ML ROOT CAUSE MODEL - TRAINING REPORT\n")
        f.write("=" * 60 + "\n\n")
        f.write(f"Dataset: {DATASET_PATH}\n")
        f.write(f"Total Rows: {len(df)}\n")
        f.write(f"Train/Test Split: 80/20\n")
        f.write(f"Model: RandomForestClassifier (n_estimators=100)\n\n")
        f.write(f"Accuracy: {accuracy:.4f} ({accuracy * 100:.1f}%)\n\n")
        f.write("Classification Report:\n")
        f.write(report + "\n\n")
        f.write("Feature Importance:\n")
        for fname, fimp in feature_importance:
            f.write(f"  {fname}: {fimp:.4f}\n")
    
    print(f"\n{'=' * 60}")
    print(f"  TRAINING COMPLETE — Model saved successfully!")
    print(f"  Accuracy: {accuracy * 100:.1f}%")
    print(f"{'=' * 60}")
    
    return model, accuracy

if __name__ == "__main__":
    train_model()
