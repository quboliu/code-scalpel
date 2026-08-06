package worker

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"gorm.io/gorm"
)

func computeFingerprint(content []byte) string {
	sum := sha256.Sum256(content)
	return hex.EncodeToString(sum[:])
}

func loadExistingFingerprints(ctx context.Context, tx *gorm.DB, projectID uuid.UUID) (map[string]*models.ProjectFileFingerprint, error) {
	var rows []models.ProjectFileFingerprint
	if err := tx.WithContext(ctx).
		Where("project_id = ?", projectID).
		Find(&rows).Error; err != nil {
		return nil, fmt.Errorf("load existing fingerprints: %w", err)
	}

	result := make(map[string]*models.ProjectFileFingerprint, len(rows))
	for i := range rows {
		fp := rows[i]
		result[fp.FilePath] = &fp
	}
	return result, nil
}

type UpdateDecision int

const (
	UpdateDecisionPending UpdateDecision = iota
	UpdateDecisionSkip
	UpdateDecisionFull
)

func decideUpdate(existing, newFps map[string]*models.ProjectFileFingerprint) UpdateDecision {
	if len(existing) != len(newFps) {
		return UpdateDecisionFull
	}

	for filePath, newFP := range newFps {
		existingFP, ok := existing[filePath]
		if !ok || existingFP == nil || newFP == nil || existingFP.ContentHash != newFP.ContentHash {
			return UpdateDecisionFull
		}
	}

	return UpdateDecisionSkip
}
