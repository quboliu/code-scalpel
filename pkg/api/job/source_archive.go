package job

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// SourceArchiveFingerprinter reads the current uploaded source archive identity.
type SourceArchiveFingerprinter interface {
	CurrentFingerprint(ctx context.Context, projectID uuid.UUID) (string, error)
}

type s3SourceArchiveFingerprinter struct {
	client *s3.Client
}

// NewS3SourceArchiveFingerprinter adapts the S3 client to the job source seam.
func NewS3SourceArchiveFingerprinter(client *s3.Client) SourceArchiveFingerprinter {
	if client == nil {
		return nil
	}
	return s3SourceArchiveFingerprinter{client: client}
}

func (f s3SourceArchiveFingerprinter) CurrentFingerprint(ctx context.Context, projectID uuid.UUID) (string, error) {
	objectKey := s3.GenerateProjectSourcePath(projectID.String())
	info, err := f.client.StatObject(ctx, objectKey)
	if err != nil {
		return "", fmt.Errorf("failed to inspect current source archive: %w", err)
	}

	etag := info.ETag
	if etag == "" {
		etag = "no-etag"
	}

	return fmt.Sprintf("%s:%d", etag, info.Size), nil
}
