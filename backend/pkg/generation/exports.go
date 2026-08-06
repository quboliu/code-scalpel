package generation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// This file exports internal types and functions for use by the agent card deck system.

// ExecutionData holds all data needed to execute a generation run.
type ExecutionData = executionData

// GraphInsightsSnapshot holds parsed graph analysis snapshot data.
type GraphInsightsSnapshot = graphInsightsSnapshot

// EvidenceBundle holds retrieved source code evidence snippets.
type EvidenceBundle = evidenceBundle

// ExecutionSelection holds the resolved provider/model/engine for a run.
type ExecutionSelection = executionSelection

// RenderedArtifact holds generated artifact content and metadata.
type RenderedArtifact = renderedArtifact

// ExportedBuildEvidenceBundle extracts source code evidence from project archives.
func ExportedBuildEvidenceBundle(ctx context.Context, execData *ExecutionData, insights *GraphInsightsSnapshot, s3 *s3client.Client) (*EvidenceBundle, error) {
	return buildEvidenceBundle(ctx, execData, insights, s3)
}

// ExportedBuildDeepSeekPrompts constructs LLM prompts from execution context.
func ExportedBuildDeepSeekPrompts(execData *ExecutionData, requestConfig map[string]any, insights *GraphInsightsSnapshot, insightVersion string, evidence *EvidenceBundle) (string, string, map[string]any, error) {
	return buildDeepSeekPrompts(execData, requestConfig, insights, insightVersion, evidence)
}

// ExportedBuildContextItems creates provenance context items for a generation run.
func ExportedBuildContextItems(execData *ExecutionData, requestConfig map[string]any, insights *GraphInsightsSnapshot, insightVersion string, evidence *EvidenceBundle, selection ExecutionSelection) ([]models.GenerationContextItem, map[string]any, error) {
	return buildContextItems(execData, requestConfig, insights, insightVersion, evidence, selection)
}

// ExportedRenderDeterministicArtifact produces a markdown artifact without LLM.
func ExportedRenderDeterministicArtifact(execData *ExecutionData, requestConfig map[string]any, insights *GraphInsightsSnapshot, insightVersion string, evidence *EvidenceBundle, selection ExecutionSelection) (*RenderedArtifact, error) {
	return renderDeterministicArtifact(execData, requestConfig, insights, insightVersion, evidence, selection)
}

// ExportedBuildArtifactIdentity generates title and summary for an artifact.
func ExportedBuildArtifactIdentity(execData *ExecutionData, requestConfig map[string]any, deterministic bool) (string, string) {
	return buildArtifactIdentity(execData, requestConfig, deterministic)
}

// ExportedParseJSONMap parses a JSON string into a map.
func ExportedParseJSONMap(raw string) (map[string]any, error) {
	return parseJSONMap(raw)
}

// ExportedMarshalJSONString marshals a value to a JSON string.
func ExportedMarshalJSONString(value any) (string, error) {
	return marshalJSONString(value)
}

// ExportedTruncateString truncates a string to maxRunes.
func ExportedTruncateString(input string, maxRunes int) string {
	return truncateString(input, maxRunes)
}

// LoadInsightSnapshotFromDB loads a graph insight snapshot from the database.
func LoadInsightSnapshotFromDB(ctx context.Context, db *gorm.DB, projectID uuid.UUID, sourceJob models.Job) (*GraphInsightsSnapshot, string, error) {
	if sourceJob.CompletedAt == nil {
		return nil, "", nil
	}

	version := sourceJob.CompletedAt.UTC().Format(time.RFC3339Nano)
	var snapshot models.GraphInsightSnapshot
	err := db.WithContext(ctx).
		Where("project_id = ? AND version = ?", projectID, version).
		First(&snapshot).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, version, nil
		}
		return nil, "", err
	}

	var parsed GraphInsightsSnapshot
	if err := json.Unmarshal([]byte(snapshot.Payload), &parsed); err != nil {
		return nil, "", fmt.Errorf("decode graph insight snapshot: %w", err)
	}
	return &parsed, version, nil
}

// LoadExecutionDataFromDB loads execution data for a generation-style tool call.
//
// task 202605191058: templateID / templateVersionID → diagramSetID /
// diagramSetVersionID; added referenceDocumentIDs for D3 doc-as-context.
// Missing reference documents are silently dropped — losing one between
// schedule and execution should not fail the whole run.
func LoadExecutionDataFromDB(ctx context.Context, db *gorm.DB, projectID, diagramSetID, diagramSetVersionID, sourceJobID uuid.UUID, referenceDocumentIDs []uuid.UUID) (*ExecutionData, error) {
	var project models.Project
	if err := db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, fmt.Errorf("load project: %w", err)
	}

	var ds models.DiagramSet
	if err := db.WithContext(ctx).First(&ds, "id = ?", diagramSetID).Error; err != nil {
		return nil, fmt.Errorf("load diagram set: %w", err)
	}

	var version models.DiagramSetVersion
	if err := db.WithContext(ctx).First(&version, "id = ?", diagramSetVersionID).Error; err != nil {
		return nil, fmt.Errorf("load diagram set version: %w", err)
	}

	var sourceJob models.Job
	if err := db.WithContext(ctx).First(&sourceJob, "id = ?", sourceJobID).Error; err != nil {
		return nil, fmt.Errorf("load source job: %w", err)
	}

	var refDocs []models.Document
	if len(referenceDocumentIDs) > 0 {
		if err := db.WithContext(ctx).Where("id IN ?", referenceDocumentIDs).Find(&refDocs).Error; err != nil {
			return nil, fmt.Errorf("load reference documents: %w", err)
		}
	}

	return &ExecutionData{
		Project:            project,
		DiagramSet:         ds,
		Version:            version,
		SourceJob:          sourceJob,
		ReferenceDocuments: refDocs,
	}, nil
}

// ResolveExecutionSelectionFromConfig resolves execution selection from config.
func ResolveExecutionSelectionFromConfig(cfg interface {
	ResolveProvider(string) string
	DefaultModelFor(string) string
	HasDeepSeekCredentials() bool
}, provider, model string) (ExecutionSelection, error) {
	resolvedProvider := cfg.ResolveProvider(provider)
	if model == "" {
		model = cfg.DefaultModelFor(resolvedProvider)
	}

	switch resolvedProvider {
	case "deepseek":
		if !cfg.HasDeepSeekCredentials() {
			return ExecutionSelection{}, errors.New("deepseek provider selected but no API key configured")
		}
		return ExecutionSelection{
			Provider:      resolvedProvider,
			Model:         strings.TrimSpace(model),
			Engine:        resolvedProvider,
			Deterministic: false,
		}, nil
	case "rule-based":
		if model == "" {
			model = "deterministic-markdown-v1"
		}
		return ExecutionSelection{
			Provider:      resolvedProvider,
			Model:         strings.TrimSpace(model),
			Engine:        ruleBasedEngine,
			Deterministic: true,
		}, nil
	default:
		return ExecutionSelection{}, fmt.Errorf("unsupported execution provider %q", resolvedProvider)
	}
}

// ResolveArtifactLineageFromDB resolves artifact parent and version number.
func ResolveArtifactLineageFromDB(ctx context.Context, db *gorm.DB, projectID uuid.UUID, parentArtifactIDStr string) (*uuid.UUID, int, error) {
	if strings.TrimSpace(parentArtifactIDStr) == "" {
		return nil, 1, nil
	}

	parentID, err := uuid.Parse(strings.TrimSpace(parentArtifactIDStr))
	if err != nil {
		return nil, 0, fmt.Errorf("parse parent artifact id: %w", err)
	}

	var parent models.GenerationArtifact
	if err := db.WithContext(ctx).
		Select("id", "project_id", "version_no").
		First(&parent, "id = ?", parentID).Error; err != nil {
		return nil, 0, fmt.Errorf("load parent artifact: %w", err)
	}
	if parent.ProjectID != projectID {
		return nil, 0, errors.New("parent artifact does not belong to the project")
	}

	return &parentID, parent.VersionNo + 1, nil
}
