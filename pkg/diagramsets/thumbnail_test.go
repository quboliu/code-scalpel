package diagramsets

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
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
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/svg+xml")
		_, _ = w.Write([]byte(`<svg><script>evil()</script><g/></svg>`))
	}))
	defer srv.Close()

	tr := NewThumbnailRenderer(ThumbnailRendererConfig{D2URL: srv.URL})
	svg, err := tr.Render(context.Background(), "d2", "x: hello")
	if err != nil {
		t.Fatalf("Render(d2) failed: %v", err)
	}
	if bytes.Contains(svg, []byte("<script")) {
		t.Errorf("Render did not sanitize backend output: %s", svg)
	}
}

func TestRenderTransientOn5xx(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "boom", http.StatusInternalServerError)
	}))
	defer srv.Close()

	tr := NewThumbnailRenderer(ThumbnailRendererConfig{MermaidURL: srv.URL})
	_, err := tr.Render(context.Background(), "mermaid", "graph TD; a-->b")
	if err == nil {
		t.Fatal("expected error on backend 5xx")
	}
	if !errors.Is(err, ErrRenderBackendUnavailable) {
		t.Errorf("5xx should map to ErrRenderBackendUnavailable, got: %v", err)
	}
}

func TestRenderTerminalOn4xx(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "bad source", http.StatusBadRequest)
	}))
	defer srv.Close()

	tr := NewThumbnailRenderer(ThumbnailRendererConfig{D2URL: srv.URL})
	_, err := tr.Render(context.Background(), "d2", "broken")
	if err == nil {
		t.Fatal("expected error on backend 4xx")
	}
	if errors.Is(err, ErrRenderBackendUnavailable) {
		t.Errorf("4xx should be terminal, not ErrRenderBackendUnavailable: %v", err)
	}
}

func TestRenderRejectsNonSVG(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("not an svg at all"))
	}))
	defer srv.Close()

	tr := NewThumbnailRenderer(ThumbnailRendererConfig{D2URL: srv.URL})
	if _, err := tr.Render(context.Background(), "d2", "x"); err == nil || !strings.Contains(err.Error(), "svg") {
		t.Errorf("expected non-svg rejection, got: %v", err)
	}
}

func TestRenderEmptySource(t *testing.T) {
	tr := NewThumbnailRenderer(ThumbnailRendererConfig{})
	if _, err := tr.Render(context.Background(), "d2", "   "); err == nil {
		t.Error("expected error for empty source")
	}
}
