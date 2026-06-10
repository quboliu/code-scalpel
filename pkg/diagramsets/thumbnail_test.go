package diagramsets

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestThumbnailRendererSupported(t *testing.T) {
	tr := NewThumbnailRenderer(ThumbnailRendererConfig{})
	for _, e := range []string{"graphviz", "d2", "plantuml", "mermaid"} {
		if !tr.Supported(e) {
			t.Errorf("engine %q should be supported", e)
		}
	}
	for _, e := range []string{"drawio", "excalidraw", "", "unknown"} {
		if tr.Supported(e) {
			t.Errorf("engine %q should not be supported", e)
		}
	}
}

func TestSanitizeSVG(t *testing.T) {
	in := []byte(`<svg><script>alert(1)</script><rect onload="x()" onclick='y()'/></svg>`)
	out := sanitizeSVG(in)
	if bytes.Contains(out, []byte("<script")) {
		t.Errorf("sanitizeSVG left a <script> tag: %s", out)
	}
	if bytes.Contains(out, []byte("onload")) || bytes.Contains(out, []byte("onclick")) {
		t.Errorf("sanitizeSVG left an inline event handler: %s", out)
	}
	if !bytes.Contains(out, []byte("<rect")) {
		t.Errorf("sanitizeSVG dropped legitimate markup: %s", out)
	}
}

func TestRenderGraphvizSVG(t *testing.T) {
	svg, err := renderGraphvizSVG(context.Background(), `digraph { a -> b }`)
	if err != nil {
		t.Fatalf("renderGraphvizSVG failed: %v", err)
	}
	if !bytes.Contains(svg, []byte("<svg")) {
		t.Errorf("graphviz output is not an svg: %.80s", svg)
	}
}

func TestRenderGraphvizSVGBadSource(t *testing.T) {
	if _, err := renderGraphvizSVG(context.Background(), `digraph { a -> `); err == nil {
		t.Error("expected error for malformed DOT source")
	}
}

func TestRenderRoutesToBackendAndSanitizes(t *testing.T) {
	// A stub render backend that returns an SVG carrying a <script> — Render
	// must route to it and strip the active content.
	tr := stubThumbnailRenderer(http.StatusOK, `<svg><script>evil()</script><g/></svg>`)
	svg, err := tr.Render(context.Background(), "d2", "x: hello")
	if err != nil {
		t.Fatalf("Render(d2) failed: %v", err)
	}
	if bytes.Contains(svg, []byte("<script")) {
		t.Errorf("Render did not sanitize backend output: %s", svg)
	}
}

func TestRenderTransientOn5xx(t *testing.T) {
	tr := stubThumbnailRenderer(http.StatusInternalServerError, "boom")
	_, err := tr.Render(context.Background(), "mermaid", "graph TD; a-->b")
	if err == nil {
		t.Fatal("expected error on backend 5xx")
	}
	if !errors.Is(err, ErrRenderBackendUnavailable) {
		t.Errorf("5xx should map to ErrRenderBackendUnavailable, got: %v", err)
	}
}

func TestRenderTerminalOn4xx(t *testing.T) {
	tr := stubThumbnailRenderer(http.StatusBadRequest, "bad source")
	_, err := tr.Render(context.Background(), "d2", "broken")
	if err == nil {
		t.Fatal("expected error on backend 4xx")
	}
	if errors.Is(err, ErrRenderBackendUnavailable) {
		t.Errorf("4xx should be terminal, not ErrRenderBackendUnavailable: %v", err)
	}
}

func TestRenderRejectsNonSVG(t *testing.T) {
	tr := stubThumbnailRenderer(http.StatusOK, "not an svg at all")
	if _, err := tr.Render(context.Background(), "d2", "x"); err == nil || !strings.Contains(err.Error(), "svg") {
		t.Errorf("expected non-svg rejection, got: %v", err)
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func stubThumbnailRenderer(status int, body string) *ThumbnailRenderer {
	tr := NewThumbnailRenderer(ThumbnailRendererConfig{
		D2URL:      "http://renderer.test",
		MermaidURL: "http://renderer.test",
	})
	tr.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: status,
			Status:     http.StatusText(status),
			Header:     make(http.Header),
			Body:       io.NopCloser(strings.NewReader(body)),
			Request:    req,
		}, nil
	})}
	return tr
}

func TestRenderEmptySource(t *testing.T) {
	tr := NewThumbnailRenderer(ThumbnailRendererConfig{})
	if _, err := tr.Render(context.Background(), "d2", "   "); err == nil {
		t.Error("expected error for empty source")
	}
}
