// Package s3 provides MinIO/S3 client for object storage.
package s3

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// ObjectInfo is the subset of object metadata needed by application logic.
type ObjectInfo struct {
	ETag         string
	Size         int64
	LastModified time.Time
}

// Client wraps the MinIO client with application-specific methods.
type Client struct {
	client          *minio.Client
	presignClient   *minio.Client
	bucket          string
	presignedExpiry time.Duration
}

// NewClient creates a new S3/MinIO client.
func NewClient(cfg config.MinIOConfig) (*Client, error) {
	options := &minio.Options{
		Creds:  credentials.NewStaticV4(cfg.AccessKey, cfg.SecretKey, ""),
		Secure: cfg.UseSSL,
		Region: cfg.Region,
	}
	if cfg.PathStyle {
		options.BucketLookup = minio.BucketLookupPath
	}

	client, err := minio.New(cfg.Endpoint, options)
	if err != nil {
		return nil, fmt.Errorf("failed to create MinIO client: %w", err)
	}

	presignClient := client
	if strings.TrimSpace(cfg.PublicEndpoint) != "" {
		presignEndpoint, presignSecure := parseEndpoint(cfg.PublicEndpoint, cfg.UseSSL)
		presignOptions := &minio.Options{
			Creds:  credentials.NewStaticV4(cfg.AccessKey, cfg.SecretKey, ""),
			Secure: presignSecure,
			Region: cfg.Region,
		}
		if cfg.PathStyle {
			presignOptions.BucketLookup = minio.BucketLookupPath
		}
		pc, err := minio.New(presignEndpoint, presignOptions)
		if err != nil {
			return nil, fmt.Errorf("failed to create MinIO presign client: %w", err)
		}
		presignClient = pc
	}

	return &Client{
		client:          client,
		presignClient:   presignClient,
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

// BucketExists returns whether the configured bucket exists.
func (c *Client) BucketExists(ctx context.Context) (bool, error) {
	return c.client.BucketExists(ctx, c.bucket)
}

// GetPresignedUploadURL generates a presigned URL for uploading an object.
func (c *Client) GetPresignedUploadURL(ctx context.Context, objectKey string) (string, error) {
	presignedURL, err := c.presignClient.PresignedPutObject(ctx, c.bucket, objectKey, c.presignedExpiry)
	if err != nil {
		return "", fmt.Errorf("failed to generate presigned upload URL: %w", err)
	}
	return presignedURL.String(), nil
}

// GetPresignedDownloadURL generates a presigned URL for downloading an object.
func (c *Client) GetPresignedDownloadURL(ctx context.Context, objectKey string) (string, error) {
	reqParams := make(url.Values)
	presignedURL, err := c.presignClient.PresignedGetObject(ctx, c.bucket, objectKey, c.presignedExpiry, reqParams)
	if err != nil {
		return "", fmt.Errorf("failed to generate presigned download URL: %w", err)
	}
	return presignedURL.String(), nil
}

func parseEndpoint(endpoint string, defaultSecure bool) (string, bool) {
	ep := strings.TrimSpace(endpoint)
	if ep == "" {
		return endpoint, defaultSecure
	}

	if !strings.Contains(ep, "://") {
		return ep, defaultSecure
	}

	u, err := url.Parse(ep)
	if err != nil {
		return endpoint, defaultSecure
	}

	host := u.Host
	if host == "" {
		host = u.Path
	}

	secure := defaultSecure
	if u.Scheme == "https" {
		secure = true
	} else if u.Scheme == "http" {
		secure = false
	}

	return host, secure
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

// StatObject returns normalized object metadata for the given key.
func (c *Client) StatObject(ctx context.Context, objectKey string) (*ObjectInfo, error) {
	info, err := c.client.StatObject(ctx, c.bucket, objectKey, minio.StatObjectOptions{})
	if err != nil {
		return nil, err
	}

	return &ObjectInfo{
		ETag:         strings.Trim(info.ETag, `"`),
		Size:         info.Size,
		LastModified: info.LastModified.UTC(),
	}, nil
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

// GenerateProjectSourcePath generates the S3 path for the latest uploaded source archive.
func GenerateProjectSourcePath(projectID string) string {
	return fmt.Sprintf("projects/%s/source.zip", projectID)
}

// GenerateArtifactPath generates the S3 path for analysis artifacts.
func GenerateArtifactPath(projectID, commitHash, analyzerVersion, filename string) string {
	return fmt.Sprintf("artifacts/%s/%s/%s/%s", projectID, commitHash, analyzerVersion, filename)
}
