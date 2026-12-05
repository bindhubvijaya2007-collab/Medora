"""AI/ML package for MEDORA.

Only transparent, rule-based components are active in this prototype. No
Scikit-learn model is trained or served because no approved dataset with a
defined target, permitted use and evaluation plan exists. The modules here
enforce that refusal programmatically instead of documenting it only in prose.
"""

from ai.inference.predict import ModelUnavailable, predict
from ai.training.train import TrainingRefused

__all__ = ["ModelUnavailable", "TrainingRefused", "predict"]
