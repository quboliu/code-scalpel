package api

import (
	"bytes"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
)

func (r *Router) registerRenderProxyRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	rg.POST("/render/plantuml", authMiddleware, r.proxyPlantUML)
	rg.POST("/render/d2", authMiddleware, r.proxyD2)
}

// proxyPlantUML proxies diagram rendering requests to the PlantUML server.
// Accepts POST with raw PlantUML text, returns SVG.
func (r *Router) proxyPlantUML(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.String(http.StatusBadRequest, "failed to read body")
		return
	}

	encoded := plantUMLEncode(string(body))
	plantumlURL := fmt.Sprintf("http://plantuml-server:8080/svg/~h%s", encoded)

	resp, err := http.Get(plantumlURL)
	if err != nil {
		c.String(http.StatusBadGateway, "PlantUML server unreachable: %v", err)
		return
	}
	defer resp.Body.Close()

	svg, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "image/svg+xml", svg)
}

// plantUMLEncode encodes PlantUML source as hex for the ~h URL format.
func plantUMLEncode(source string) string {
	return hex.EncodeToString([]byte(source))
}

// proxyD2 proxies diagram rendering to the D2 renderer container.
func (r *Router) proxyD2(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.String(http.StatusBadRequest, "failed to read body")
		return
	}

	req, err := http.NewRequestWithContext(c.Request.Context(), "POST", "http://d2-renderer:3002/render", io.NopCloser(c.Request.Body))
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to create request")
		return
	}
	_ = body // body already consumed by io.ReadAll; re-create from body bytes
	req.Body = io.NopCloser(bytes.NewReader(body))
	req.Header.Set("Content-Type", "text/plain")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		c.String(http.StatusBadGateway, "D2 renderer unreachable: %v", err)
		return
	}
	defer resp.Body.Close()

	svg, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "image/svg+xml", svg)
}
