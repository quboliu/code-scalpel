package generation

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

func TestOpenAIEmbeddingClientOmitsDimensionsByDefault(t *testing.T) {
	var got map[string]any
	client := newEmbeddingTestClient(t, config.EmbeddingConfig{
		Model:      "BAAI/bge-m3",
		Dimensions: 3,
	}, func(r *http.Request) (*http.Response, error) {
		decodeEmbeddingRequest(t, r, &got)
		return embeddingHTTPResponse(t, [][]float32{{0.1, 0.2, 0.3}}), nil
	})

	if _, err := client.Embed(context.Background(), []string{"hello"}); err != nil {
		t.Fatalf("Embed() error = %v", err)
	}
	if _, ok := got["dimensions"]; ok {
		t.Fatalf("request body includes dimensions by default: %#v", got)
	}
}

func TestOpenAIEmbeddingClientSendsDimensionsWhenExplicitlyEnabledForSupportedModel(t *testing.T) {
	var got map[string]any
	client := newEmbeddingTestClient(t, config.EmbeddingConfig{
		Model:          "text-embedding-3-small",
		Dimensions:     3,
		SendDimensions: true,
	}, func(r *http.Request) (*http.Response, error) {
		decodeEmbeddingRequest(t, r, &got)
		return embeddingHTTPResponse(t, [][]float32{{0.1, 0.2, 0.3}}), nil
	})

	if _, err := client.Embed(context.Background(), []string{"hello"}); err != nil {
		t.Fatalf("Embed() error = %v", err)
	}
	if got["dimensions"] != float64(3) {
		t.Fatalf("request dimensions = %#v, want 3; body=%#v", got["dimensions"], got)
	}
}

func TestOpenAIEmbeddingClientOmitsDimensionsForUnsupportedModelEvenWhenEnabled(t *testing.T) {
	var got map[string]any
	client := newEmbeddingTestClient(t, config.EmbeddingConfig{
		Model:          "BAAI/bge-m3",
		Dimensions:     3,
		SendDimensions: true,
	}, func(r *http.Request) (*http.Response, error) {
		decodeEmbeddingRequest(t, r, &got)
		return embeddingHTTPResponse(t, [][]float32{{0.1, 0.2, 0.3}}), nil
	})

	if _, err := client.Embed(context.Background(), []string{"hello"}); err != nil {
		t.Fatalf("Embed() error = %v", err)
	}
	if _, ok := got["dimensions"]; ok {
		t.Fatalf("request body includes dimensions for unsupported model: %#v", got)
	}
}

func TestOpenAIEmbeddingClientFailsClosedOnDimensionMismatch(t *testing.T) {
	client := newEmbeddingTestClient(t, config.EmbeddingConfig{
		Model:      "BAAI/bge-m3",
		Dimensions: 3,
	}, func(r *http.Request) (*http.Response, error) {
		return embeddingHTTPResponse(t, [][]float32{{0.1, 0.2}}), nil
	})

	_, err := client.Embed(context.Background(), []string{"hello"})
	if err == nil {
		t.Fatal("Embed() error = nil, want dimension mismatch")
	}
	if !strings.Contains(err.Error(), "embedding response dimension mismatch") ||
		!strings.Contains(err.Error(), "got=2") ||
		!strings.Contains(err.Error(), "want=3") {
		t.Fatalf("Embed() error = %q, want explicit dimension mismatch", err)
	}
}

func newEmbeddingTestClient(t *testing.T, cfg config.EmbeddingConfig, roundTrip roundTripFunc) *OpenAIEmbeddingClient {
	t.Helper()
	cfg.BaseURL = "https://embedding.test"
	cfg.APIKey = "test-key"
	client := NewOpenAIEmbeddingClient(cfg)
	client.httpClient = &http.Client{Transport: roundTrip}
	return client
}

func decodeEmbeddingRequest(t *testing.T, r *http.Request, out *map[string]any) {
	t.Helper()
	if r.URL.String() != "https://embedding.test/embeddings" {
		t.Fatalf("request URL = %q, want https://embedding.test/embeddings", r.URL.String())
	}
	if r.Method != http.MethodPost {
		t.Fatalf("request method = %q, want POST", r.Method)
	}
	if err := json.NewDecoder(r.Body).Decode(out); err != nil {
		t.Fatalf("decode request: %v", err)
	}
}

func embeddingHTTPResponse(t *testing.T, embeddings [][]float32) *http.Response {
	t.Helper()
	data := make([]openAIEmbeddingData, 0, len(embeddings))
	for idx, embedding := range embeddings {
		data = append(data, openAIEmbeddingData{
			Index:     idx,
			Embedding: embedding,
		})
	}
	body, err := json.Marshal(openAIEmbeddingResponse{Data: data})
	if err != nil {
		t.Fatalf("marshal response: %v", err)
	}
	return &http.Response{
		StatusCode: http.StatusOK,
		Header:     make(http.Header),
		Body:       io.NopCloser(strings.NewReader(string(body))),
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) {
	return f(r)
}
