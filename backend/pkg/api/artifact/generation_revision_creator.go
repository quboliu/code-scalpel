package artifact

import (
	"errors"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationapi "github.com/quboliu/code-scalpel/backend/pkg/api/generation"
)

type generationRevisionRunCreator struct {
	inner RevisionRunCreator
}

// NewGenerationRevisionRunCreator translates generation revision errors into artifact errors.
func NewGenerationRevisionRunCreator(inner RevisionRunCreator) RevisionRunCreator {
	if inner == nil {
		return nil
	}
	return generationRevisionRunCreator{inner: inner}
}

func (c generationRevisionRunCreator) CreateRevisionRunFromArtifact(artifactID, userID uuid.UUID, comment string) (*models.GenerationRun, error) {
	run, err := c.inner.CreateRevisionRunFromArtifact(artifactID, userID, comment)
	if err != nil {
		return nil, artifactRevisionErrorFromGeneration(err)
	}
	return run, nil
}

func artifactRevisionErrorFromGeneration(err error) error {
	switch {
	case errors.Is(err, generationapi.ErrGenerationNotAuthorized):
		return ErrArtifactNotAuthorized
	case errors.Is(err, generationapi.ErrGenerationArtifactNotFound):
		return ErrArtifactNotFound
	case errors.Is(err, generationapi.ErrGenerationDiagramSetNotFound):
		return ErrArtifactRevisionDiagramSetNotFound
	case errors.Is(err, generationapi.ErrGenerationDiagramSetVersionNotFound):
		return ErrArtifactRevisionDiagramSetVersionNotFound
	case errors.Is(err, generationapi.ErrGenerationSourceJobNotFound):
		return ErrArtifactRevisionSourceJobNotFound
	case errors.Is(err, generationapi.ErrGenerationSourceJobNotSuccessful):
		return ErrArtifactRevisionSourceJobNotSuccessful
	case errors.Is(err, generationapi.ErrGenerationSourceJobRequired):
		return ErrArtifactRevisionSourceJobRequired
	case errors.Is(err, generationapi.ErrGenerationSourceFingerprintMissing):
		return ErrArtifactRevisionSourceFingerprintMissing
	default:
		return err
	}
}
