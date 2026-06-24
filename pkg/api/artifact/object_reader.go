package artifact

import (
	"context"
	"io"

	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// ArtifactObjectReader loads persisted artifact payloads by object key.
type ArtifactObjectReader interface {
	ReadArtifactObject(ctx context.Context, objectKey string) ([]byte, error)
}

type s3ArtifactObjectReader struct {
	client *s3client.Client
}

// NewS3ArtifactObjectReader adapts the storage S3 client for artifact downloads.
func NewS3ArtifactObjectReader(client *s3client.Client) ArtifactObjectReader {
	if client == nil {
		return nil
	}
	return s3ArtifactObjectReader{client: client}
}

func (r s3ArtifactObjectReader) ReadArtifactObject(ctx context.Context, objectKey string) ([]byte, error) {
	reader, err := r.client.Download(ctx, objectKey)
	if err != nil {
		return nil, err
	}
	defer reader.Close()

	return io.ReadAll(reader)
}
