# Model artifacts

No model artifacts are committed: no approved dataset exists, so nothing was
trained. Any future artifact must ship with:

* a model card (`backend/governance/model_cards/`),
* the dataset manifest entry and hash,
* evaluation results on a held-out split,
* an approval record and monitoring plan.

`ai/inference/predict.py` refuses to load an artifact unless approval is added
through governance review; untrained files must never be served.
