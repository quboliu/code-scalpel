package api

import (
	"net/http"
	"testing"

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
