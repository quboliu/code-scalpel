package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// EmbeddingProvider generates vector embeddings for text.
type EmbeddingProvider interface {
	Name() string
	Available() bool
	Embed(ctx context.Context, texts []string) ([][]float32, error)
	Dimensions() int
}

// OpenAIEmbeddingClient calls an OpenAI-compatible embeddings API.
type OpenAIEmbeddingClient struct {
	baseURL        string
	apiKey         string
	model          string
	dimensions     int
	sendDimensions bool
	httpClient     *http.Client
}

// NewOpenAIEmbeddingClient creates an embedding client from config.
func NewOpenAIEmbeddingClient(cfg config.EmbeddingConfig) *OpenAIEmbeddingClient {
	if strings.TrimSpace(cfg.APIKey) == "" {
		return nil
	}
	baseURL := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if baseURL == "" {
		baseURL = "https://api.openai.com/v1"
	}
	model := strings.TrimSpace(cfg.Model)
	if model == "" {
		model = "text-embedding-3-small"
	}
	dims := cfg.Dimensions
	if dims <= 0 {
		dims = 1536
	}
	return &OpenAIEmbeddingClient{
		baseURL:        baseURL,
		apiKey:         strings.TrimSpace(cfg.APIKey),
		model:          model,
		dimensions:     dims,
		sendDimensions: cfg.SendDimensions && supportsEmbeddingDimensions(model),
		httpClient:     &http.Client{Timeout: 60 * time.Second},
	}
}

func (c *OpenAIEmbeddingClient) Name() string    { return "openai" }
func (c *OpenAIEmbeddingClient) Available() bool { return c != nil && c.apiKey != "" }
func (c *OpenAIEmbeddingClient) Dimensions() int { return c.dimensions }

// Embed generates embeddings for the given texts in a single batch.
func (c *OpenAIEmbeddingClient) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	if !c.Available() {
		return nil, fmt.Errorf("embedding client is not configured")
	}
	if len(texts) == 0 {
		return nil, nil
	}

	payload := openAIEmbeddingRequest{
		Model: c.model,
		Input: texts,
	}
	if c.sendDimensions {
		payload.Dimensions = &c.dimensions
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("marshal embedding request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/embeddings", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("embedding API call failed: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("embedding API error: status=%d body=%s", resp.StatusCode, truncateString(string(respBody), 500))
	}

	var parsed openAIEmbeddingResponse
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return nil, fmt.Errorf("parse embedding response: %w", err)
	}

	results := make([][]float32, len(texts))
	seen := make([]bool, len(texts))
	for _, item := range parsed.Data {
		if item.Index < 0 || item.Index >= len(results) {
			return nil, fmt.Errorf("embedding response index out of range: index=%d texts=%d", item.Index, len(texts))
		}
		if seen[item.Index] {
			return nil, fmt.Errorf("embedding response duplicate index: index=%d", item.Index)
		}
		if got := len(item.Embedding); got != c.dimensions {
			return nil, fmt.Errorf("embedding response dimension mismatch: model=%s index=%d got=%d want=%d", c.model, item.Index, got, c.dimensions)
		}
		results[item.Index] = item.Embedding
		seen[item.Index] = true
	}
	for idx, ok := range seen {
		if !ok {
			return nil, fmt.Errorf("embedding response missing index: index=%d", idx)
		}
	}
	return results, nil
}

func supportsEmbeddingDimensions(model string) bool {
	switch strings.ToLower(strings.TrimSpace(model)) {
	case "text-embedding-3-small", "text-embedding-3-large":
		return true
	default:
		return false
	}
}

type openAIEmbeddingRequest struct {
	Model      string   `json:"model"`
	Input      []string `json:"input"`
	Dimensions *int     `json:"dimensions,omitempty"`
}

type openAIEmbeddingResponse struct {
	Data []openAIEmbeddingData `json:"data"`
}

type openAIEmbeddingData struct {
	Index     int       `json:"index"`
	Embedding []float32 `json:"embedding"`
}
