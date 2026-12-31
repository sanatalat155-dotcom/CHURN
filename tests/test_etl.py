import json
from pathlib import Path
from src.etl import run_etl


def test_etl_outputs_match_summary(tmp_path: Path):
    raw_csv = Path("data/raw/Churn_Modelling.csv")
    customers_out = tmp_path / "customers.json"
    summary_out = tmp_path / "summary.json"

    summary = run_etl(
        raw_csv=raw_csv,
        customers_out=customers_out,
        summary_out=summary_out,
    )
    records = json.loads(customers_out.read_text(encoding="utf-8"))

    assert summary["records"] == len(records) == 10000
    assert summary["exited"] + summary["retained"] == 10000
    assert "Surname" not in records[0]
    assert "RowNumber" not in records[0]
    assert summary_out.exists()