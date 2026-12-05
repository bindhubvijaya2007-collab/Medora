# Datasets

No training data is committed to this repository.

Requirements before a dataset is added:

* documented source, licence and permitted use (including ML training);
* de-identification and data-minimisation review;
* clinically agreed target definition;
* a held-out evaluation split;
* a recorded hash and version in `manifest.json`.

FAERS is **not** acceptable as a training-label source: spontaneous reports do
not establish causation and are not confirmed allergies or interactions.

The demo catalogue in `backend/data/processed` is illustrative application data
and is explicitly not a training dataset.
