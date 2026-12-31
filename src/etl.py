from __future__ import annotations

import hashlib
import json
from pathlib import Path
import pandas as pd

REQUIRED_COLUMNS = {
    "CustomerId",
    "CreditScore",
    "Geography",
    "Gender",
    "Age",
    "Tenure",
    "Balance",
    "NumOfProducts",
    "HasCrCard",
    "IsActiveMember",
    "EstimatedSalary",
    "Exited",
}
DROP_IF_PRESENT = ["RowNumber", "Surname"]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()


def run_etl(
    raw_csv: Path = Path("data/raw/Churn_Modelling.csv"),
    customers_out: Path = Path("customers.json"),
    summary_out: Path = Path("results/summary.json"),
) -> dict:
    if not raw_csv.exists():
        raise FileNotFoundError(f"Missing raw dataset: {raw_csv}")

    df = pd.read_csv(raw_csv)
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"Missing required columns: {sorted(missing)}")

    if df.empty:
        raise ValueError("Dataset is empty.")

    if not set(df["Exited"].dropna().unique()).issubset({0, 1}):
        raise ValueError("Exited column must contain only 0 and 1.")

    cleaned = df.drop(columns=[c for c in DROP_IF_PRESENT if c in df.columns]).copy()

    customers_out.parent.mkdir(parents=True, exist_ok=True)
    summary_out.parent.mkdir(parents=True, exist_ok=True)

    records = cleaned.to_dict(orient="records")
    customers_out.write_text(json.dumps(records, indent=2), encoding="utf-8")

    total = int(len(cleaned))
    exited = int(cleaned["Exited"].sum())
    retained = total - exited

    summary = {
        "source_file": str(raw_csv).replace("\\", "/"),
        "source_sha256": sha256_file(raw_csv),
        "dropped_columns": [c for c in DROP_IF_PRESENT if c in df.columns],
        "records": total,
        "exited": exited,
        "retained": retained,
        "churn_rate": round(exited / total, 4),
        "avg_age": round(float(cleaned["Age"].mean()), 2),
        "total_balance": round(float(cleaned["Balance"].sum()), 2),
        "churned_balance_at_risk": round(
            float(cleaned.loc[cleaned["Exited"] == 1, "Balance"].sum()), 2
        ),
    }
    summary_out.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


if __name__ == "__main__":
    result = run_etl()
    print(json.dumps(result, indent=2))