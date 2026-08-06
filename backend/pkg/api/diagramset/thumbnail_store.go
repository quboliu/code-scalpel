package diagramset

import (
	"context"
	"io"

	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// ThumbnailObjectInfo is the metadata needed by the thumbnail proxy.
type ThumbnailObjectInfo struct {
	ETag string
}

// ThumbnailObjectStore is the thumbnail object Interface used by the API.
type ThumbnailObjectStore interface {
	Stat(ctx context.Context, key string) (ThumbnailObjectInfo, error)
	Download(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
}

type s3ThumbnailObjectStore struct {
	client *s3client.Client
}

// NewS3ThumbnailObjectStore adapts S3 storage to the diagram thumbnail seam.
func NewS3ThumbnailObjectStore(client *s3client.Client) ThumbnailObjectStore {
	if client == nil {
		return nil
	}
	return s3ThumbnailObjectStore{client: client}
}

func (s s3ThumbnailObjectStore) Stat(ctx context.Context, key string) (ThumbnailObjectInfo, error) {
	info, err := s.client.StatObject(ctx, key)
	if err != nil {
		return ThumbnailObjectInfo{}, err
	}
	return ThumbnailObjectInfo{ETag: info.ETag}, nil
}

func (s s3ThumbnailObjectStore) Download(ctx context.Context, key string) (io.ReadCloser, error) {
	return s.client.Download(ctx, key)
}

func (s s3ThumbnailObjectStore) Delete(ctx context.Context, key string) error {
	return s.client.Delete(ctx, key)
}
