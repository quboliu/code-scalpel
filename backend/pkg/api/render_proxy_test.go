package api

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestPlantUMLEncodeUsesHex(t *testing.T) {
	source := "@startuml\nAlice -> Bob: hello\n@enduml"
	got := plantUMLEncode(source)
	want := "407374617274756d6c0a416c696365202d3e20426f623a2068656c6c6f0a40656e64756d6c"
	if got != want {
		t.Fatalf("expected %q, got %q", want, got)
	}
}

func TestRegisterRenderProxyRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	group := engine.Group("/api/v1")

	router := &Router{}
	router.registerRenderProxyRoutes(group, func(c *gin.Context) {})

	want := map[string]bool{
		"POST /api/v1/render/plantuml": false,
		"POST /api/v1/render/d2":       false,
	}
	for _, route := range engine.Routes() {
		key := route.Method + " " + route.Path
		if _, ok := want[key]; ok {
			want[key] = true
		}
	}

	for route, found := range want {
		if !found {
			t.Fatalf("expected route %s to be registered; routes=%v", route, engine.Routes())
		}
	}

	for _, route := range engine.Routes() {
		if route.Path == "/api/v1/render/plantuml" && route.Method != http.MethodPost {
			t.Fatalf("expected plantuml route to use POST, got %s", route.Method)
		}
		if route.Path == "/api/v1/render/d2" && route.Method != http.MethodPost {
			t.Fatalf("expected d2 route to use POST, got %s", route.Method)
		}
	}
}

func TestProxyPlantUMLSuccess(t *testing.T) {
	restore := overrideRenderProxyGlobals(&http.Client{Transport: renderProxyRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		if !strings.HasPrefix(req.URL.Path, "/svg/~h") {
			t.Fatalf("PlantUML path = %q, want /svg/~h...", req.URL.Path)
		}
		return renderProxyTestResponse(http.StatusOK, `<svg>plantuml</svg>`), nil
	})}, "http://plantuml.test", d2RenderURL)
	defer restore()

	recorder := performRenderProxyPost("/render/plantuml", "@startuml\nA -> B\n@enduml")

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body=%s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	if got := recorder.Body.String(); got != `<svg>plantuml</svg>` {
		t.Fatalf("body = %q, want PlantUML SVG", got)
	}
}

func TestProxyPlantUMLRejectsOversizedResponse(t *testing.T) {
	oversized := bytes.Repeat([]byte("x"), maxRenderProxyResponseBytes+1)
	restore := overrideRenderProxyGlobals(&http.Client{Transport: renderProxyRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		return renderProxyTestResponse(http.StatusOK, string(oversized)), nil
	})}, "http://plantuml.test", d2RenderURL)
	defer restore()

	recorder := performRenderProxyPost("/render/plantuml", "@startuml\nA -> B\n@enduml")

	assertRenderProxyError(t, recorder, http.StatusBadGateway, "render_response_too_large")
}

func TestProxyPlantUMLNon2xxReturnsErrorEnvelope(t *testing.T) {
	restore := overrideRenderProxyGlobals(&http.Client{Transport: renderProxyRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		return renderProxyTestResponse(http.StatusInternalServerError, "upstream failed"), nil
	})}, "http://plantuml.test", d2RenderURL)
	defer restore()

	recorder := performRenderProxyPost("/render/plantuml", "@startuml\nA -> B\n@enduml")

	assertRenderProxyError(t, recorder, http.StatusBadGateway, "plantuml_upstream_status")
}

func TestProxyD2SuccessReplaysRequestBody(t *testing.T) {
	restore := overrideRenderProxyGlobals(&http.Client{Transport: renderProxyRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		body, err := io.ReadAll(req.Body)
		if err != nil {
			t.Fatalf("read D2 request body: %v", err)
		}
		if string(body) != "shape: circle" {
			return renderProxyTestResponse(http.StatusBadRequest, "unexpected body"), nil
		}
		return renderProxyTestResponse(http.StatusOK, `<svg>d2</svg>`), nil
	})}, plantUMLRenderBaseURL, "http://d2.test/render")
	defer restore()

	recorder := performRenderProxyPost("/render/d2", "shape: circle")

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body=%s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	if got := recorder.Body.String(); got != `<svg>d2</svg>` {
		t.Fatalf("body = %q, want D2 SVG", got)
	}
}

func TestProxyD2TimeoutReturnsErrorEnvelope(t *testing.T) {
	restore := overrideRenderProxyGlobals(&http.Client{
		Timeout: 10 * time.Millisecond,
		Transport: renderProxyRoundTripFunc(func(req *http.Request) (*http.Response, error) {
			<-req.Context().Done()
			return nil, req.Context().Err()
		}),
	}, plantUMLRenderBaseURL, "http://d2.test/render")
	defer restore()

	recorder := performRenderProxyPost("/render/d2", "shape: circle")

	assertRenderProxyError(t, recorder, http.StatusBadGateway, "d2_upstream_unreachable")
}

func performRenderProxyPost(path, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	router := &Router{}
	router.registerRenderProxyRoutes(engine.Group(""), func(c *gin.Context) {})

	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	recorder := httptest.NewRecorder()
	engine.ServeHTTP(recorder, req)
	return recorder
}

func assertRenderProxyError(t *testing.T, recorder *httptest.ResponseRecorder, wantStatus int, wantCode string) {
	t.Helper()
	if recorder.Code != wantStatus {
		t.Fatalf("status = %d, want %d; body=%s", recorder.Code, wantStatus, recorder.Body.String())
	}
	var body renderProxyErrorResponse
	if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error response: %v; body=%s", err, recorder.Body.String())
	}
	if body.Code != wantCode {
		t.Fatalf("code = %q, want %q; body=%+v", body.Code, wantCode, body)
	}
	if body.Error == "" {
		t.Fatal("error response message is empty")
	}
}

func overrideRenderProxyGlobals(client *http.Client, plantURL, d2URL string) func() {
	oldClient := renderProxyHTTPClient
	oldPlantURL := plantUMLRenderBaseURL
	oldD2URL := d2RenderURL

	renderProxyHTTPClient = client
	plantUMLRenderBaseURL = plantURL
	d2RenderURL = d2URL

	return func() {
		renderProxyHTTPClient = oldClient
		plantUMLRenderBaseURL = oldPlantURL
		d2RenderURL = oldD2URL
	}
}

type renderProxyRoundTripFunc func(*http.Request) (*http.Response, error)

func (f renderProxyRoundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func renderProxyTestResponse(status int, body string) *http.Response {
	return &http.Response{
		StatusCode: status,
		Header:     make(http.Header),
		Body:       io.NopCloser(strings.NewReader(body)),
	}
}
