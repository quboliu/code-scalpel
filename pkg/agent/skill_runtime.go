package agent

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func buildSkillRuntimeVars(projectID string, sessionID uuid.UUID, deck *models.Skill, inputJSON string, options map[string]string) map[string]string {
	vars := map[string]string{
		"project_id": projectID,
		"session_id": sessionID.String(),
	}

	if parsed := parseInputJSON(inputJSON); parsed != nil {
		for _, key := range []string{"goal", "output_language", "source_job_id", "parent_artifact_id"} {
			if v, ok := parsed[key].(string); ok && v != "" {
				vars[key] = v
			}
		}
	}

	if v, ok := options["diagram_set_id"]; ok && v != "" {
		vars["diagram_set_id"] = v
	} else if deck != nil && deck.DiagramSetID != nil {
		vars["diagram_set_id"] = deck.DiagramSetID.String()
	}
	if v, ok := options["diagram_set_version_id"]; ok && v != "" {
		vars["diagram_set_version_id"] = v
	} else if deck != nil && deck.DiagramSetVersionID != nil {
		vars["diagram_set_version_id"] = deck.DiagramSetVersionID.String()
	}
	if v, ok := options["reference_document_ids"]; ok {
		vars["reference_document_ids"] = v
	} else {
		vars["reference_document_ids"] = ""
	}

	if _, ok := vars["output_language"]; !ok {
		vars["output_language"] = "zh"
	}

	return vars
}
