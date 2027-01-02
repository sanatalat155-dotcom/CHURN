from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    auc,
    brier_score_loss,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier

DROP_COLS = {"RowNumber", "CustomerId", "Surname", "Exited"}
TARGET_COL = "Exited"


def evaluate_probs(y_true: np.ndarray, probs: np.ndarray) -> dict:
    roc = float(roc_auc_score(y_true, probs))
    precision, recall, _ = precision_recall_curve(y_true, probs)
    pr_auc = float(auc(recall, precision))
    brier = float(brier_score_loss(y_true, probs))

    thresholds = np.linspace(0.1, 0.9, 81)
    best_t, best_f1 = 0.5, -1.0
    for t in thresholds:
        preds = (probs >= t).astype(int)
        score = f1_score(y_true, preds, zero_division=0)
        if score > best_f1:
            best_f1 = float(score)
            best_t = float(t)

    preds_best = (probs >= best_t).astype(int)
    top_k = max(1, int(np.ceil(0.10 * len(y_true))))
    top_idx = np.argsort(probs)[::-1][:top_k]
    recall_at_top_decile = float(y_true[top_idx].sum() / max(1, y_true.sum()))

    return {
        "roc_auc": round(roc, 4),
        "pr_auc": round(pr_auc, 4),
        "brier_score": round(brier, 4),
        "best_threshold": round(best_t, 2),
        "f1_at_best_threshold": round(best_f1, 4),
        "precision_at_best_threshold": round(
            float(precision_score(y_true, preds_best, zero_division=0)), 4
        ),
        "recall_at_best_threshold": round(
            float(recall_score(y_true, preds_best, zero_division=0)), 4
        ),
        "recall_at_top_decile": round(recall_at_top_decile, 4),
    }


def run_training(
    raw_csv: Path = Path("data/raw/Churn_Modelling.csv"),
    metrics_out: Path = Path("results/metrics.json"),
    scores_out: Path = Path("results/scored_test_sample.json"),
    random_state: int = 42,
) -> dict:
    df = pd.read_csv(raw_csv)
    feature_cols = [c for c in df.columns if c not in DROP_COLS]
    X = df[feature_cols].copy()
    y = df[TARGET_COL].astype(int).to_numpy()

    cat_cols = [c for c in ["Geography", "Gender"] if c in X.columns]
    num_cols = [c for c in feature_cols if c not in cat_cols]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=random_state
    )

    preprocessor = ColumnTransformer(
        transformers=[
            (
                "num",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="median")),
                        ("scaler", StandardScaler()),
                    ]
                ),
                num_cols,
            ),
            (
                "cat",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("ohe", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                cat_cols,
            ),
        ]
    )

    models = {
        "logistic_regression": Pipeline(
            [
                ("prep", preprocessor),
                (
                    "clf",
                    LogisticRegression(
                        max_iter=1000,
                        class_weight="balanced",
                        random_state=random_state,
                    ),
                ),
            ]
        ),
        "decision_tree": Pipeline(
            [
                ("prep", preprocessor),
                (
                    "clf",
                    DecisionTreeClassifier(
                        max_depth=6,
                        min_samples_leaf=25,
                        random_state=random_state,
                    ),
                ),
            ]
        ),
        "random_forest": Pipeline(
            [
                ("prep", preprocessor),
                (
                    "clf",
                    RandomForestClassifier(
                        n_estimators=200,
                        min_samples_leaf=5,
                        class_weight="balanced",
                        random_state=random_state,
                        n_jobs=-1,
                    ),
                ),
            ]
        ),
        "hist_gradient_boosting": Pipeline(
            [
                ("prep", preprocessor),
                (
                    "clf",
                    HistGradientBoostingClassifier(
                        max_iter=200,
                        learning_rate=0.05,
                        random_state=random_state,
                    ),
                ),
            ]
        ),
    }

    report = {
        "dataset": str(raw_csv).replace("\\", "/"),
        "split": {"test_size": 0.2, "stratified": True, "random_state": random_state},
        "excluded_columns": sorted(DROP_COLS),
        "models": {},
    }

    best_model_name = None
    best_pr_auc = -1.0
    best_probs = None

    for name, pipe in models.items():
        pipe.fit(X_train, y_train)
        probs = pipe.predict_proba(X_test)[:, 1]
        metrics = evaluate_probs(y_test, probs)
        report["models"][name] = metrics
        if metrics["pr_auc"] > best_pr_auc:
            best_pr_auc = metrics["pr_auc"]
            best_model_name = name
            best_probs = probs

    report["selected_model"] = best_model_name

    metrics_out.parent.mkdir(parents=True, exist_ok=True)
    metrics_out.write_text(json.dumps(report, indent=2), encoding="utf-8")

    test_df = X_test.copy()
    test_df["Exited"] = y_test
    test_df["churn_prob"] = np.round(best_probs, 4)
    test_df["risk_decile"] = (
        pd.qcut(test_df["churn_prob"], q=10, labels=False, duplicates="drop") + 1
    )

    lift = (
        test_df.groupby("risk_decile", observed=False)
        .agg(
            customers=("Exited", "count"),
            actual_churn_rate=("Exited", "mean"),
            avg_pred_prob=("churn_prob", "mean"),
        )
        .sort_index(ascending=False)
        .reset_index()
    )
    lift["actual_churn_rate"] = lift["actual_churn_rate"].round(4)
    lift["avg_pred_prob"] = lift["avg_pred_prob"].round(4)

    scores_out.parent.mkdir(parents=True, exist_ok=True)
    scores_out.write_text(
        json.dumps(
            {
                "selected_model": best_model_name,
                "test_decile_lift": lift.to_dict(orient="records"),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return report


if __name__ == "__main__":
    out = run_training()
    print(json.dumps(out, indent=2))
