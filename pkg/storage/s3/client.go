// Package s3 provides MinIO/S3 client for object storage.
package s3

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// Client wraps the MinIO client with application-specific methods.
type Client struct {
	client          *minio.Client
	bucket          string
	presignedExpiry time.Duration
}

// NewClient creates a new S3/MinIO client.
func NewClient(cfg config.MinIOConfig) (*Client, error) {
	client, err := minio.New(cfg.Endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(cfg.AccessKey, cfg.SecretKey, ""),
		Secure: cfg.UseSSL,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create MinIO client: %w", err)
	}

	return &Client{
		client:          client,
		bucket:          cfg.Bucket,
		presignedExpiry: cfg.PresignedExpiry,
	}, nil
}

// EnsureBucket creates the bucket if it doesn't exist.
func (c *Client) EnsureBucket(ctx context.Context) error {
	exists, err := c.client.BucketExists(ctx, c.bucket)
	if err != nil {
		return fmt.Errorf("failed to check bucket existence: %w", err)
	}

	if !exists {
		err = c.client.MakeBucket(ctx, c.bucket, minio.MakeBucketOptions{})
		if err != nil {
			return fmt.Errorf("failed to create bucket: %w", err)
		}
		slog.Info("Created S3 bucket", "bucket", c.bucket)
	}

	return nil
}

// GetPresignedUploadURL generates a presigned URL for uploading an object.
func (c *Client) GetPresignedUploadURL(ctx context.Context, objectKey string) (string, error) {
	presignedURL, err := c.client.PresignedPutObject(ctx, c.bucket, objectKey, c.presignedExpiry)
	if err != nil {
		return "", fmt.Errorf("failed to generate presigned upload URL: %w", err)
	}
	return presignedURL.String(), nil
}

// GetPresignedDownloadURL generates a presigned URL for downloading an object.
func (c *Client) GetPresignedDownloadURL(ctx context.Context, objectKey string) (string, error) {
	reqParams := make(url.Values)
	presignedURL, err := c.client.PresignedGetObject(ctx, c.bucket, objectKey, c.presignedExpiry, reqParams)
	if err != nil {
		return "", fmt.Errorf("failed to generate presigned download URL: %w", err)
	}
	return presignedURL.String(), nil
}

// ObjectExists checks if an object exists.
func (c *Client) ObjectExists(ctx context.Context, objectKey string) (bool, error) {
	_, err := c.client.StatObject(ctx, c.bucket, objectKey, minio.StatObjectOptions{})
	if err != nil {
		errResp := minio.ToErrorResponse(err)
		if errResp.Code == "NoSuchKey" {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// Upload uploads data to S3.
func (c *Client) Upload(ctx context.Context, objectKey string, reader io.Reader, size int64, contentType string) error {
	_, err := c.client.PutObject(ctx, c.bucket, objectKey, reader, size, minio.PutObjectOptions{
		ContentType: contentType,
	})
	if err != nil {
		return fmt.Errorf("failed to upload object: %w", err)
	}
	return nil
}

// Download downloads data from S3.
func (c *Client) Download(ctx context.Context, objectKey string) (io.ReadCloser, error) {
	obj, err := c.client.GetObject(ctx, c.bucket, objectKey, minio.GetObjectOptions{})
	if err != nil {
		return nil, fmt.Errorf("failed to download object: %w", err)
	}
	return obj, nil
}

// DownloadToFile downloads an object from S3 to a local file.
func (c *Client) DownloadToFile(ctx context.Context, objectKey, destPath string) error {
	err := c.client.FGetObject(ctx, c.bucket, objectKey, destPath, minio.GetObjectOptions{})
	if err != nil {
		return fmt.Errorf("failed to download object to file: %w", err)
	}
	return nil
}

// Delete deletes an object from S3.
func (c *Client) Delete(ctx context.Context, objectKey string) error {
	err := c.client.RemoveObject(ctx, c.bucket, objectKey, minio.RemoveObjectOptions{})
	if err != nil {
		return fmt.Errorf("failed to delete object: %w", err)
	}
	return nil
}

// Bucket returns the bucket name.
func (c *Client) Bucket() string {
	return c.bucket
}

// GenerateSourcePath generates the S3 path for project source code.
func GenerateSourcePath(projectID, commitHash string) string {
	return fmt.Sprintf("sources/%s/%s.zip", projectID, commitHash)
}

// GenerateArtifactPath generates the S3 path for analysis artifacts.
func GenerateArtifactPath(projectID, commitHash, analyzerVersion, filename string) string {
	return fmt.Sprintf("artifacts/%s/%s/%s/%s", projectID, commitHash, analyzerVersion, filename)
}
