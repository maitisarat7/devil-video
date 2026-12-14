"""Server-wide runtime feature flags persisted to local JSON for free-tier resource control."""

from __future__ import annotations

import json
from pathlib import Path

from app.config import ROOT_DIR
from app.models import FeatureFlagsConfig, FeatureFlagsPatch

FLAGS_FILE = ROOT_DIR / "feature_flags.json"


def get_feature_flags() -> FeatureFlagsConfig:
    if FLAGS_FILE.is_file():
        try:
            raw = json.loads(FLAGS_FILE.read_text(encoding="utf-8"))
            return FeatureFlagsConfig.model_validate(raw)
        except Exception:
            pass
    return FeatureFlagsConfig()


def update_feature_flags(patch: FeatureFlagsPatch) -> FeatureFlagsConfig:
    current = get_feature_flags()
    if patch.free_user_whisper_enabled is not None:
        current.free_user_whisper_enabled = patch.free_user_whisper_enabled
    if patch.free_user_tts_enabled is not None:
        current.free_user_tts_enabled = patch.free_user_tts_enabled
    if patch.free_user_server_export_enabled is not None:
        current.free_user_server_export_enabled = patch.free_user_server_export_enabled

    FLAGS_FILE.write_text(current.model_dump_json(indent=2), encoding="utf-8")
    return current
