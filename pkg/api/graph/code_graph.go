package graph

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	csneo4j "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

var ErrCardsUaCodeGraphNotAvailable = errors.New("cards ua code graph is not available")

// cardsUaCodeScope 是 v1 投影范围（project-level bounded projection）。进 cache key，
// 为 lazy-load（package/neighborhood/path）预留同协议扩展位。
const cardsUaCodeScope = "project"

// codeGraphContentType 是 UA CodeGraph 响应 MIME（JSON read model）。
const codeGraphContentType = "application/json; charset=utf-8"

// GetCardsUaCodeGraph handles the optional UA native CodeGraph source for Cards.
//
// Neo4j remains the single source of truth. The response is a UA-shaped CodeGraph
// read model produced by the dedicated Code Display Projection (package, file,
// anchored symbol facts + behavior relations + package dependencies), NOT the
// KnowledgeGraph fetch. Auth, project access, and error conventions mirror
// /graph/domain and /graph/knowledge (204 when the producer is unavailable;
// 403/404/500 as usual). The body is served with ETag/gzip like the Map GeoJSON.
func (h *Handler) GetCardsUaCodeGraph(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	body, etag, err := h.service.GetCardsUaCodeGraph(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrCardsUaCodeGraphNotAvailable) {
			c.Status(http.StatusNoContent)
			return
		}
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get UA code graph"})
		return
	}

	// ETag 取自实际 body 内容（投影读时派生）：输出变 → ETag 必变，杜绝陈旧缓存复用 304。
	if match := c.GetHeader("If-None-Match"); match != "" && match == etag {
		c.Status(http.StatusNotModified)
		return
	}
	c.Header("ETag", etag)
	c.Header("Cache-Control", "private, max-age=0, must-revalidate")
	c.Header("Vary", "Accept-Encoding")
	// gzip：CodeGraph（含全量符号 + 关系 + 依赖 + 诊断）体积可观，文本压缩比高（~4-5×）。
	if strings.Contains(c.GetHeader("Accept-Encoding"), "gzip") {
		if gzBody, gerr := gzipBytes(body); gerr == nil {
			c.Header("Content-Encoding", "gzip")
			c.Data(http.StatusOK, codeGraphContentType, gzBody)
			return
		}
	}
	c.Data(http.StatusOK, codeGraphContentType, body)
}

// GetCardsUaCodeGraph 产出 UA CodeGraph 的 marshaled bytes + etag。专属 Code Display
// Projection 读模型 + response cache + singleflight；不再复用 getCardsUaKnowledgeBaseGraph。
func (s *Service) GetCardsUaCodeGraph(ctx context.Context, projectID, userID uuid.UUID) ([]byte, string, error) {
	project, err := s.loadAccessibleProject(ctx, projectID, userID)
	if err != nil {
		return nil, "", err
	}
	if s.neo4jClient == nil {
		return nil, "", ErrCardsUaCodeGraphNotAvailable
	}

	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil {
		return nil, "", err
	}

	pid := projectID.String()
	budget := csneo4j.DefaultCodeDisplayBudget()
	signature := cardsUaCodeCacheSignature(version, cardsUaCodeScope, budget)
	if entry, ok := s.getCachedCardsUaCode(pid, signature); ok {
		return entry.body, entry.etag, nil
	}

	built, err, _ := s.cardsUaCodeGroup.Do(pid+":"+signature, func() (any, error) {
		if entry, ok := s.getCachedCardsUaCode(pid, signature); ok {
			return entry, nil
		}
		projection, perr := s.neo4jClient.ReadCodeDisplayProjection(ctx, pid, budget)
		if perr != nil {
			return nil, perr
		}
		response := BuildCardsUaCodeGraph(project, projection, version)
		body, merr := json.Marshal(response)
		if merr != nil {
			return nil, merr
		}
		entry := codeGraphEntry{signature: signature, etag: mapBodyETag(body), body: body}
		s.setCachedCardsUaCode(pid, entry)
		return entry, nil
	})
	if err != nil {
		return nil, "", err
	}
	entry, ok := built.(codeGraphEntry)
	if !ok {
		return nil, "", errors.New("cards ua code graph singleflight returned unexpected type")
	}
	return entry.body, entry.etag, nil
}

// cardsUaCodeCacheSignature 是缓存命中签名：version + scope + budget（含 policyVersion）。
// 任一变化即视为不同投影，自动失效旧缓存。
func cardsUaCodeCacheSignature(version, scope string, budget csneo4j.CodeDisplayBudget) string {
	return "code:" + version + ":" + scope + ":" + budget.Signature()
}
