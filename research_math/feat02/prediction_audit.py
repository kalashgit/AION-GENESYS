"""Reject analogous full-sample scaler / target-as-input evaluation leakage.

Metadata is a necessary guard, not proof of model correctness. No imported
screenshot-repository source or licensed market data is used.
"""
from research_math.synthetic_5pct import GateError


def validate_prediction_claim(*, fit_end_ms, evaluation_start_ms, feature_end_ms,
                              decision_ms, prediction_input_role):
    if any(type(x) is not int for x in (fit_end_ms,evaluation_start_ms,feature_end_ms,decision_ms)):
        raise GateError("REJECTED_PREDICTION_TIMELINE")
    if fit_end_ms >= evaluation_start_ms:
        raise GateError("REJECTED_FULL_SAMPLE_SCALER_OR_FIT_LEAKAGE")
    if feature_end_ms > decision_ms:
        raise GateError("REJECTED_FUTURE_PREDICTORS")
    if prediction_input_role != "AS_OF_FEATURES":
        raise GateError("REJECTED_TARGET_AS_PREDICTION_INPUT")
    return {"status":"METADATA_CHECKED_NOT_INDEPENDENT_MODEL_VERIFICATION", "can_promote":False}
