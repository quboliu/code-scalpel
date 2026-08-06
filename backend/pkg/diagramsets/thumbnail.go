package diagramsets

import (
	"bytes"
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/goccy/go-graphviz"
)

// ErrRenderBackendUnavailable marks a transient render failure (backend
// unreachable / 5xx). The reconciler keeps such rows `pending` and retries,
// rather than flipping them to a terminal `failed` state.
var ErrRenderBackendUnavailable = errors.New("render backend unavailable")

// Thumbnail pre-rendering (task 202605210841).
//
// ThumbnailRenderer turns one diagram's DSL source into a static SVG used as
// the /diagram-sets card preview, replacing per-visit client-side rendering.
//
// Render backend per engine (design 03 §10.4):
//   - graphviz: in-process via go-graphviz (pure Go + WASM, no cgo / no
//     system graphviz) — keeps the dependency a Go module, not an image
//     package.
//   - d2 / plantuml: existing render containers over HTTP.
//   - mermaid: dedicated mermaid-renderer container (headless chromium).
//
// excalidraw / drawio are JSON documents with no SVG render pipeline; the
// renderer reports them unsupported and the card keeps its tinted placeholder.

const (
	// maxThumbnailBytes caps a rendered SVG. A malformed or hostile source
	// can balloon into a multi-MB document and exhaust memory on upload /
	// proxy; anything larger is treated as a render failure.
	maxThumbnailBytes = 2 << 20 // 2 MiB

	// Per-engine render timeouts. mermaid drives a headless browser and is
	// by far the slowest; the rest are near-instant.
	graphvizRenderTimeout = 5 * time.Second
	d2RenderTimeout       = 8 * time.Second
	plantumlRenderTimeout = 8 * time.Second
	mermaidRenderTimeout  = 20 * time.Second
)

// ThumbnailRenderer renders diagram sources to sanitized SVG bytes.
type ThumbnailRenderer struct {
	httpClient  *http.Client
	d2URL       string
	plantumlURL string
	mermaidURL  string
}

// ThumbnailRendererConfig overrides the render backend endpoints. Empty
// fields fall back to the docker-compose service defaults.
type ThumbnailRendererConfig struct {
	D2URL       string
	PlantUMLURL string
	MermaidURL  string
}

// NewThumbnailRenderer builds a renderer, filling unset endpoints with the
// docker-compose service defaults (same hosts the live-preview proxies use).
func NewThumbnailRenderer(cfg ThumbnailRendererConfig) *ThumbnailRenderer {
	pick := func(v, def string) string {
		if strings.TrimSpace(v) == "" {
			return def
		}
		return strings.TrimRight(v, "/")
	}
	return &ThumbnailRenderer{
		httpClient:  &http.Client{},
		d2URL:       pick(cfg.D2URL, "http://d2-renderer:3002"),
		plantumlURL: pick(cfg.PlantUMLURL, "http://plantuml-server:8080"),
		mermaidURL:  pick(cfg.MermaidURL, "http://mermaid-renderer:3000"),
	}
}

// ThumbnailSupportedEngines is the set of engines with a server-side render
// path. drawio / excalidraw are intentionally excluded.
var ThumbnailSupportedEngines = map[string]bool{
	"graphviz": true,
	"d2":       true,
	"plantuml": true,
	"mermaid":  true,
}

// Supported reports whether the engine can be pre-rendered server-side.
func (tr *ThumbnailRenderer) Supported(engine string) bool {
	return ThumbnailSupportedEngines[engine]
}

// Render returns sanitized SVG bytes for the given engine + source. The
// caller's ctx bounds the operation; Render layers a per-engine timeout on
// top so one slow backend cannot exceed expectations.
func (tr *ThumbnailRenderer) Render(ctx context.Context, engine, source string) ([]byte, error) {
	if strings.TrimSpace(source) == "" {
		return nil, fmt.Errorf("empty source")
	}

	var (
		svg []byte
		err error
	)
	switch engine {
	case "graphviz":
		cctx, cancel := context.WithTimeout(ctx, graphvizRenderTimeout)
		svg, err = renderGraphvizSVG(cctx, source)
		cancel()
	case "d2":
		cctx, cancel := context.WithTimeout(ctx, d2RenderTimeout)
		svg, err = tr.httpRender(cctx, http.MethodPost, tr.d2URL+"/render", "text/plain", []byte(source))
		cancel()
	case "plantuml":
		cctx, cancel := context.WithTimeout(ctx, plantumlRenderTimeout)
		url := tr.plantumlURL + "/svg/~h" + hex.EncodeToString([]byte(source))
		svg, err = tr.httpRender(cctx, http.MethodGet, url, "", nil)
		cancel()
	case "mermaid":
		cctx, cancel := context.WithTimeout(ctx, mermaidRenderTimeout)
		svg, err = tr.httpRender(cctx, http.MethodPost, tr.mermaidURL+"/render", "text/plain", []byte(source))
		cancel()
	default:
		return nil, fmt.Errorf("unsupported engine %q", engine)
	}
	if err != nil {
		return nil, err
	}

	if len(svg) == 0 {
		return nil, fmt.Errorf("renderer returned empty output")
	}
	if len(svg) > maxThumbnailBytes {
		return nil, fmt.Errorf("rendered svg exceeds %d bytes", maxThumbnailBytes)
	}
	if !bytes.Contains(svg, []byte("<svg")) {
		return nil, fmt.Errorf("renderer output is not an svg")
	}
	return sanitizeSVG(svg), nil
}

// ValidateSource performs a real render pass to check whether engine source
// is syntactically valid, without the caller needing the SVG bytes. It is
// Render's thin sibling for callers that only care pass/fail (drawchat's
// post-generation gate, drawtools' generate/modify repair loop) — same
// backends, same 4xx-vs-5xx semantics:
//
//   - nil: source rendered successfully.
//   - error wrapping ErrRenderBackendUnavailable: the render backend itself
//     is unreachable / erroring (5xx, network failure, timeout). This is NOT
//     a verdict on the source — callers must not reject user content on this
//     basis, only treat it as "validation temporarily unavailable".
//   - any other non-nil error: the source failed to render (backend 4xx, or
//     a local parse failure for the in-process graphviz path) — a genuine
//     syntax/semantic problem in the source. The error message carries the
//     backend's diagnostic text so it can be fed back to an LLM repair pass.
func (tr *ThumbnailRenderer) ValidateSource(ctx context.Context, engine, source string) error {
	_, err := tr.Render(ctx, engine, source)
	return err
}

// DefaultRenderValidator is a package-level renderer sharing the same
// docker-compose service defaults as the thumbnail pre-render pipeline
// (pkg/api/router.go wires an equivalent instance for thumbnails). Source
// validation call sites that don't already own a renderer instance
// (pkg/api/drawchat, pkg/agent/tools/drawtools) use this instead of each
// standing up their own http.Client.
var DefaultRenderValidator = NewThumbnailRenderer(ThumbnailRendererConfig{})

// ValidateEngineSource is the package-level convenience wrapper around
// DefaultRenderValidator.ValidateSource — see its docstring for the
// nil / ErrRenderBackendUnavailable / genuine-error contract.
func ValidateEngineSource(ctx context.Context, engine, source string) error {
	return DefaultRenderValidator.ValidateSource(ctx, engine, source)
}

// httpRender POSTs/GETs a render backend and returns the response body,
// bounding the read so an oversized response cannot exhaust memory.
func (tr *ThumbnailRenderer) httpRender(ctx context.Context, method, url, contentType string, body []byte) ([]byte, error) {
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, url, reader)
	if err != nil {
		return nil, err
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	resp, err := tr.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrRenderBackendUnavailable, err)
	}
	defer resp.Body.Close()

	out, err := io.ReadAll(io.LimitReader(resp.Body, maxThumbnailBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read render response: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		// 5xx is a backend-side fault → transient; 4xx is a bad source → terminal.
		if resp.StatusCode >= 500 {
			return nil, fmt.Errorf("%w: status %d", ErrRenderBackendUnavailable, resp.StatusCode)
		}
		return nil, fmt.Errorf("render backend status %d: %s", resp.StatusCode, clipString(string(out), 200))
	}
	return out, nil
}

// renderGraphvizSVG renders DOT source to SVG in-process via go-graphviz
// (pure Go, WASM-backed — no system graphviz, no cgo).
func renderGraphvizSVG(ctx context.Context, source string) ([]byte, error) {
	g, err := graphviz.New(ctx)
	if err != nil {
		return nil, fmt.Errorf("graphviz init: %w", err)
	}
	defer g.Close()

	graph, err := graphviz.ParseBytes([]byte(source))
	if err != nil {
		return nil, fmt.Errorf("graphviz parse: %w", err)
	}
	defer graph.Close()

	var buf bytes.Buffer
	if err := g.Render(ctx, graph, graphviz.SVG, &buf); err != nil {
		return nil, fmt.Errorf("graphviz render: %w", err)
	}
	return buf.Bytes(), nil
}

var (
	svgScriptTagRe = regexp.MustCompile(`(?is)<script.*?</script>`)
	svgOnHandlerRe = regexp.MustCompile(`(?i)\son\w+\s*=\s*("[^"]*"|'[^']*')`)
)

// sanitizeSVG strips active content from an SVG before it is cached and
// served. Browsers already disable scripting for <img>-loaded SVGs; this is
// defense in depth for the rare malformed or hostile source.
func sanitizeSVG(svg []byte) []byte {
	svg = svgScriptTagRe.ReplaceAll(svg, nil)
	svg = svgOnHandlerRe.ReplaceAll(svg, nil)
	return svg
}

func clipString(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}
