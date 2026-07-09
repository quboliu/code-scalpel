package api

import (
	"bytes"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const (
	renderProxyTimeout          = 30 * time.Second
	maxRenderProxyResponseBytes = 8 << 20
)

var (
	renderProxyHTTPClient     = &http.Client{Timeout: renderProxyTimeout}
	plantUMLRenderBaseURL     = "http://plantuml-server:8080"
	d2RenderURL               = "http://d2-renderer:3002/render"
	errRenderResponseTooLarge = errors.New("render response too large")
)

type renderProxyErrorResponse struct {
	Code  string `json:"code"`
	Error string `json:"error"`
}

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
	plantumlURL := fmt.Sprintf("%s/svg/~h%s", strings.TrimRight(plantUMLRenderBaseURL, "/"), encoded)

	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodGet, plantumlURL, nil)
	if err != nil {
		writeRenderProxyError(c, http.StatusInternalServerError, "plantuml_request_create_failed", "failed to create PlantUML request")
		return
	}

	resp, err := renderProxyHTTPClient.Do(req)
	if err != nil {
		writeRenderProxyError(c, http.StatusBadGateway, "plantuml_upstream_unreachable", "PlantUML server unreachable")
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		writeRenderProxyError(c, http.StatusBadGateway, "plantuml_upstream_status", fmt.Sprintf("PlantUML server returned status %d", resp.StatusCode))
		return
	}

	svg, err := readRenderProxyBody(resp.Body)
	if err != nil {
		writeRenderProxyReadError(c, "plantuml", err)
		return
	}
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

	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, d2RenderURL, bytes.NewReader(body))
	if err != nil {
		writeRenderProxyError(c, http.StatusInternalServerError, "d2_request_create_failed", "failed to create D2 request")
		return
	}
	req.Header.Set("Content-Type", "text/plain")

	resp, err := renderProxyHTTPClient.Do(req)
	if err != nil {
		writeRenderProxyError(c, http.StatusBadGateway, "d2_upstream_unreachable", "D2 renderer unreachable")
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		writeRenderProxyError(c, http.StatusBadGateway, "d2_upstream_status", fmt.Sprintf("D2 renderer returned status %d", resp.StatusCode))
		return
	}

	svg, err := readRenderProxyBody(resp.Body)
	if err != nil {
		writeRenderProxyReadError(c, "d2", err)
		return
	}
	c.Data(resp.StatusCode, "image/svg+xml", svg)
}

func readRenderProxyBody(body io.Reader) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(body, maxRenderProxyResponseBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxRenderProxyResponseBytes {
		return nil, errRenderResponseTooLarge
	}
	return data, nil
}

func writeRenderProxyReadError(c *gin.Context, upstream string, err error) {
	if errors.Is(err, errRenderResponseTooLarge) {
		writeRenderProxyError(c, http.StatusBadGateway, "render_response_too_large", fmt.Sprintf("%s render response exceeds size limit", upstream))
		return
	}
	writeRenderProxyError(c, http.StatusBadGateway, upstream+"_response_read_failed", fmt.Sprintf("%s render response could not be read", upstream))
}

func writeRenderProxyError(c *gin.Context, status int, code, message string) {
	c.JSON(status, renderProxyErrorResponse{
		Code:  code,
		Error: message,
	})
}
