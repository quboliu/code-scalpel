package generation

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"strings"
	"syscall"
	"time"
)

const (
	generationRequestMaxAttempts = 3
	generationRequestBackoff     = 400 * time.Millisecond
)

func doHTTPWithRetry(ctx context.Context, client *http.Client, operation string, newRequest func() (*http.Request, error)) (*http.Response, error) {
	var lastErr error
	for attempt := 1; attempt <= generationRequestMaxAttempts; attempt++ {
		if err := ctx.Err(); err != nil {
			return nil, err
		}

		req, err := newRequest()
		if err != nil {
			return nil, err
		}

		resp, err := client.Do(req)
		if err == nil {
			if isRetryableStatus(resp.StatusCode) && attempt < generationRequestMaxAttempts {
				_ = resp.Body.Close()
				if err := waitGenerationRetryBackoff(ctx, attempt); err != nil {
					return nil, err
				}
				continue
			}
			return resp, nil
		}

		lastErr = err
		if ctx.Err() != nil {
			return nil, err
		}
		if !isRetryableRequestError(err) {
			return nil, fmt.Errorf("%s request failed: %w", operation, err)
		}
		if attempt == generationRequestMaxAttempts {
			break
		}
		if err := waitGenerationRetryBackoff(ctx, attempt); err != nil {
			return nil, err
		}
	}

	return nil, fmt.Errorf("%s request failed after %d attempts: %w", operation, generationRequestMaxAttempts, lastErr)
}

func waitGenerationRetryBackoff(ctx context.Context, attempt int) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(time.Duration(attempt) * generationRequestBackoff):
		return nil
	}
}

func isRetryableStatus(statusCode int) bool {
	return statusCode >= http.StatusInternalServerError && statusCode <= 599
}

func isRetryableRequestError(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return false
	}
	if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
		return true
	}
	if errors.Is(err, syscall.ECONNRESET) || errors.Is(err, syscall.EPIPE) || errors.Is(err, syscall.ECONNREFUSED) {
		return true
	}
	if errors.Is(err, os.ErrDeadlineExceeded) {
		return true
	}

	var netErr net.Error
	if errors.As(err, &netErr) {
		return true
	}

	message := strings.ToLower(err.Error())
	return strings.Contains(message, "connection reset") ||
		strings.Contains(message, "server closed idle connection") ||
		strings.Contains(message, "unexpected eof")
}
