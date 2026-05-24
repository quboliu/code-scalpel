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
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// timeS3Op returns a deferred function that observes S3 operation latency.
// Usage: `defer timeS3Op("put")()` at the top of an S3-calling method.
func timeS3Op(op string) func() {
	start := time.Now()
	return func() {
		metrics.S3OperationDuration.WithLabelValues(op).Observe(time.Since(start).Seconds())
	}
}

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
	defer timeS3Op("make_bucket")()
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
	defer timeS3Op("bucket_exists")()
	return c.client.BucketExists(ctx, c.bucket)
}

// GetPresignedUploadURL generates a presigned URL for uploading an object.
func (c *Client) GetPresignedUploadURL(ctx context.Context, objectKey string) (string, error) {
	defer timeS3Op("presign_put")()
	presignedURL, err := c.presignClient.PresignedPutObject(ctx, c.bucket, objectKey, c.presignedExpiry)
	if err != nil {
		return "", fmt.Errorf("failed to generate presigned upload URL: %w", err)
	}
	return presignedURL.String(), nil
}

// GetPresignedDownloadURL generates a presigned URL for downloading an object.
func (c *Client) GetPresignedDownloadURL(ctx context.Context, objectKey string) (string, error) {
	defer timeS3Op("presign_get")()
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
	defer timeS3Op("stat")()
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
	defer timeS3Op("stat")()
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
	defer timeS3Op("put")()
	_, err := c.client.PutObject(ctx, c.bucket, objectKey, reader, size, minio.PutObjectOptions{
		ContentType: contentType,
	})
	if err != nil {
		return fmt.Errorf("failed to upload object: %w", err)
	}
	metrics.S3BytesTransferred.WithLabelValues("upload").Add(float64(size))
	return nil
}

// Download downloads data from S3.
func (c *Client) Download(ctx context.Context, objectKey string) (io.ReadCloser, error) {
	defer timeS3Op("get")()
	obj, err := c.client.GetObject(ctx, c.bucket, objectKey, minio.GetObjectOptions{})
	if err != nil {
		return nil, fmt.Errorf("failed to download object: %w", err)
	}
	return obj, nil
}

// DownloadToFile downloads an object from S3 to a local file.
func (c *Client) DownloadToFile(ctx context.Context, objectKey, destPath string) error {
	defer timeS3Op("get_file")()
	err := c.client.FGetObject(ctx, c.bucket, objectKey, destPath, minio.GetObjectOptions{})
	if err != nil {
		return fmt.Errorf("failed to download object to file: %w", err)
	}
	return nil
}

// Delete deletes an object from S3.
func (c *Client) Delete(ctx context.Context, objectKey string) error {
	defer timeS3Op("delete")()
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

// GenerateSpaceBlobPath returns the content-addressable key for a Space file
// payload. Layout: space-blobs/{sha256[:2]}/{sha256[2:4]}/{sha256} — the two
// 2-char shards spread blobs across 65 536 prefix buckets so a single MinIO
// directory never grows past ~16 entries on average.
//
// task 202605240923-space-storage-m1-foundations (T2/T5).
func GenerateSpaceBlobPath(sha256Hex string) string {
	if len(sha256Hex) < 4 {
		// Defensive: real sha256 is 64 chars; fall back to a flat key rather
		// than panicking. Caller should validate upstream.
		return fmt.Sprintf("space-blobs/_short/%s", sha256Hex)
	}
	return fmt.Sprintf("space-blobs/%s/%s/%s", sha256Hex[:2], sha256Hex[2:4], sha256Hex)
}
