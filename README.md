# RetainIQ — Interactive Customer Churn Dashboard

A responsive browser-based analytics dashboard inspired by modern business intelligence project sites. It uses your supplied `Churn_Modelling.csv` dataset (10,000 records).

## Features
- KPI cards: customer count, churn rate, retained count, average age
- Interactive filters: geography, gender, churn status
- Dynamic charts: churn distribution, churn by geography, churn by age band
- Insight cards that recalculate with filters
- Searchable, paginated customer directory
- Export the currently filtered customer records to CSV
- Interactive risk explorer with adjustable inputs
- Responsive sidebar and mobile layout

## Important dataset note
The uploaded dataset is a bank customer churn dataset. It contains demographics and account fields and uses `Exited` as the target. It does not contain subscription billing events, product usage telemetry, support tickets, or NPS. This dashboard analyzes only the fields that are actually present. Surname and row number are omitted from the dashboard JSON; customer IDs are retained for record lookup.

## Run in VS Code
1. Extract the ZIP file.
2. In VS Code, choose **File → Open Folder** and open this project folder (the folder containing `web/index.html`).
3. Install the **Live Server** extension by Ritwick Dey (one time).
4. Right-click `web/index.html` and choose **Open with Live Server**.
5. The dashboard opens in your browser.

Do not double-click `web/index.html` to open it as a `file://` page. The browser may block loading the JSON dataset. Use Live Server so `fetch("customers.json")` works.

## Online library
The page loads Chart.js from jsDelivr CDN and fonts from Google Fonts. Internet access is needed for those external assets. The data itself is local.

## Risk explorer disclaimer
The risk explorer is a transparent, illustrative rule-based score for interaction and learning. It is **not** a trained machine-learning prediction, calibrated probability, or financial recommendation. The separate Python ML project can be used for model training and evaluation.

## Folder structure
```text
CHURN/
├── .github/workflows/ci.yml
├── .gitignore
├── PROJECT-BRIEF.md
├── README.md
├── customers.json
├── requirements.txt
├── data/
│   └── raw/
│       └── Churn_Modelling.csv
├── results/
│   ├── summary.json
│   ├── metrics.json
│   └── scored_test_sample.json
├── src/
│   ├── __init__.py
│   ├── etl.py
│   └── train.py
├── tests/
│   ├── __init__.py
│   └── test_etl.py
└── web/
    ├── index.html
    ├── app.js
    └── style.css
```
## Dataset Summary (`Churn_Modelling.csv`)
- **Records:** 10,000 bank customers (`Exited` target)
- **Baseline churn rate:** 20.4% (2,037 exited / 7,963 retained)
- **Note:** This repo contains the interactive dashboard, rule-based risk explorer, and reproducible ML evaluation outputs (`results/metrics.json` and `results/scored_test_sample.json`).
- **Artifacts:** [results/summary.json](results/summary.json), [results/metrics.json](results/metrics.json), [results/scored_test_sample.json](results/scored_test_sample.json)

## ML Pipeline & Benchmarks
- **Reproduce locally:**
  ```powershell
  python -m src.etl
  python -m src.train
  pytest -q
  ```
  - **Model evaluation (`decision_tree` selected over `logistic_regression`):**
  - **ROC-AUC:** `0.8452` vs `0.7772`
  - **PR-AUC:** `0.6663` vs `0.4664`
  - **Brier score:** `0.1071` vs `0.1942`
- **Windows App Control note:** On Windows hosts where Application Control blocks `scikit-learn`'s `_gradient_boosting` DLL, `src/train.py` stubs `_gradient_boosting` so training and evaluation still run cleanly.
