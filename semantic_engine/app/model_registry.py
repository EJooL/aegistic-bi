"""Milestone 1 — Multi-Model Semantic Layer Registry & Studio Manager."""

from __future__ import annotations

from pathlib import Path
from typing import Optional

from semantic_engine.app.config import Settings
from semantic_engine.app.data_sources import sanitize_identifier
from semantic_engine.app.schemas import (
    SemanticModelDetailResponse,
    SemanticModelSummary,
    ValidateYamlResponse,
)
from semantic_engine.app.semantic_loader import (
    SemanticModel,
    load_semantic_model,
    parse_semantic_yaml,
)

BUILTIN_MODEL_NAME = "nusantara_commerce"


class SemanticModelRegistry:
    """Discovers, validates, and manages multiple Semantic Model YAML files."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.models_dir = settings.semantic_models_dir
        self.models_dir.mkdir(parents=True, exist_ok=True)

    def _iter_model_files(self) -> list[Path]:
        files = sorted(self.models_dir.glob("*.yaml")) + sorted(
            self.models_dir.glob("*.yml")
        )
        # Ensure primary configured commerce.yaml comes first
        primary = self.settings.semantic_model_path.resolve()
        ordered: list[Path] = []
        if primary.exists():
            ordered.append(primary)
        for f in files:
            if f.resolve() != primary:
                ordered.append(f)
        return ordered

    def _to_summary(self, model: SemanticModel, path: Path) -> SemanticModelSummary:
        return SemanticModelSummary(
            model_name=model.model_name,
            display_name=model.display_name,
            version=model.version,
            currency=model.currency,
            description=model.description,
            source_id=model.source_id,
            metrics_count=len(model.metrics),
            dimensions_count=len(model.dimensions),
            file_name=path.name,
            is_builtin=(model.model_name == BUILTIN_MODEL_NAME),
        )

    def list_models(self) -> list[SemanticModelSummary]:
        summaries: list[SemanticModelSummary] = []
        seen: set[str] = set()
        for path in self._iter_model_files():
            try:
                model = load_semantic_model(path)
            except Exception:
                continue
            if model.model_name in seen:
                continue
            seen.add(model.model_name)
            summaries.append(self._to_summary(model, path))
        return summaries

    def get_model_and_path(
        self, model_name: Optional[str] = None
    ) -> tuple[SemanticModel, Path]:
        target = (model_name or BUILTIN_MODEL_NAME).strip()
        if target == BUILTIN_MODEL_NAME and self.settings.semantic_model_path.exists():
            return (
                load_semantic_model(self.settings.semantic_model_path),
                self.settings.semantic_model_path,
            )
        for path in self._iter_model_files():
            try:
                model = load_semantic_model(path)
            except Exception:
                continue
            if model.model_name == target:
                return model, path
        raise FileNotFoundError(f"Semantic model '{target}' not found.")

    def get_model(self, model_name: Optional[str] = None) -> SemanticModel:
        model, _ = self.get_model_and_path(model_name)
        return model

    def get_model_detail(self, model_name: str) -> SemanticModelDetailResponse:
        model, path = self.get_model_and_path(model_name)
        return SemanticModelDetailResponse(
            summary=self._to_summary(model, path),
            yaml_content=path.read_text(encoding="utf-8"),
            catalog=model.to_catalog_response(),
        )

    def validate_yaml(self, yaml_content: str) -> ValidateYamlResponse:
        try:
            model = parse_semantic_yaml(yaml_content)
            return ValidateYamlResponse(
                valid=True,
                model_name=model.model_name,
                display_name=model.display_name,
                metrics_count=len(model.metrics),
                dimensions_count=len(model.dimensions),
            )
        except Exception as exc:
            return ValidateYamlResponse(valid=False, error=str(exc))

    def save_model(
        self, yaml_content: str, overwrite: bool = True
    ) -> SemanticModelSummary:
        model = parse_semantic_yaml(yaml_content)
        existing_path: Optional[Path] = None
        try:
            _, existing_path = self.get_model_and_path(model.model_name)
        except FileNotFoundError:
            existing_path = None

        if existing_path is not None and not overwrite:
            raise FileExistsError(
                f"Semantic model '{model.model_name}' already exists."
            )

        target_path = existing_path or (
            self.models_dir / f"{sanitize_identifier(model.model_name)}.yaml"
        )
        target_path.write_text(yaml_content, encoding="utf-8")
        return self._to_summary(model, target_path)

    def delete_model(self, model_name: str) -> bool:
        if model_name == BUILTIN_MODEL_NAME:
            raise ValueError("Built-in 'nusantara_commerce' model cannot be deleted.")
        try:
            _, path = self.get_model_and_path(model_name)
        except FileNotFoundError:
            return False
        path.unlink(missing_ok=True)
        return True
