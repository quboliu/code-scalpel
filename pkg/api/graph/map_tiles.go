package graph

import (
	"context"
	"errors"
	"fmt"
	"hash/fnv"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"google.golang.org/protobuf/proto"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/maptile"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

const protobufContentType = "application/x-protobuf"

// maxTileCellsPerRequest 限制单次批量取瓦片的 cell 数（护栏）。
const maxTileCellsPerRequest = 256

// GetMapManifest 返回项目当前活跃地图版本的 manifest（proto 序列化）+ 版本号（D6）。
// 鉴权与现有 graph 接口同栈（owner / public 可读）。无地图返回 (nil, "", nil)。
func (s *Service) GetMapManifest(ctx context.Context, projectID, userID uuid.UUID) ([]byte, string, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, "", err
	}
	if s.mapTileStore == nil {
		return nil, "", nil
	}
	manifest, version, err := s.mapTileStore.GetManifest(ctx, projectID)
	if err != nil {
		return nil, "", err
	}
	if manifest == nil {
		return nil, "", nil
	}
	b, err := maptile.Marshal(manifest)
	if err != nil {
		return nil, "", err
	}
	return b, version, nil
}

// GetMapTiles 批量取活跃版本下指定 cell 的瓦片，组装成 MapTileBatch（proto 序列化）。
// 返回 (bytes, version, error)；version 为空表示项目尚无地图。瓦片顺序与请求 cell 序一致。
func (s *Service) GetMapTiles(ctx context.Context, projectID, userID uuid.UUID, refs []maptile.CellRef) ([]byte, string, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, "", err
	}
	if s.mapTileStore == nil {
		return nil, "", nil
	}
	raw, version, err := s.mapTileStore.GetTiles(ctx, projectID, refs)
	if err != nil {
		return nil, "", err
	}
	if version == "" {
		return nil, "", nil
	}
	batch := &mapv1.MapTileBatch{ProjectId: projectID.String(), LayoutVersion: version}
	for _, ref := range refs {
		payload, ok := raw[ref]
		if !ok {
			continue
		}
		tile := &mapv1.MapTile{}
		if err := proto.Unmarshal(payload, tile); err != nil {
			return nil, "", fmt.Errorf("unmarshal tile %d/%d/%d: %w", ref.LOD, ref.CellX, ref.CellY, err)
		}
		batch.Tiles = append(batch.Tiles, tile)
	}
	b, err := maptile.Marshal(batch)
	if err != nil {
		return nil, "", err
	}
	return b, version, nil
}

// GetMapManifestHandler GET /:id/graph/map/manifest
func (h *Handler) GetMapManifestHandler(c *gin.Context) {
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
	body, version, err := h.service.GetMapManifest(c.Request.Context(), projectID, userID)
	if err != nil {
		writeMapError(c, err)
		return
	}
	if body == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Map not available; rebuild layout first"})
		return
	}
	etag := mapETag(version, "manifest")
	if match := c.GetHeader("If-None-Match"); match != "" && match == etag {
		c.Status(http.StatusNotModified)
		return
	}
	c.Header("ETag", etag)
	c.Header("Cache-Control", "private, max-age=0, must-revalidate")
	c.Data(http.StatusOK, protobufContentType, body)
}

// GetMapTilesHandler GET /:id/graph/map/tiles?lod=&cells=cx_cy,cx_cy,...
func (h *Handler) GetMapTilesHandler(c *gin.Context) {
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
	lod, err := strconv.Atoi(strings.TrimSpace(c.Query("lod")))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid or missing lod"})
		return
	}
	cellsParam := strings.TrimSpace(c.Query("cells"))
	refs, err := parseCells(int32(lod), cellsParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}
	if len(refs) == 0 {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "No cells requested"})
		return
	}

	body, version, err := h.service.GetMapTiles(c.Request.Context(), projectID, userID, refs)
	if err != nil {
		writeMapError(c, err)
		return
	}
	if version == "" {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Map not available; rebuild layout first"})
		return
	}
	// 强 ETag = 版本 + lod + cells 集合，cell 范围不变且版本不变即命中。
	etag := mapETag(version, fmt.Sprintf("tiles:%d:%s", lod, cellsParam))
	if match := c.GetHeader("If-None-Match"); match != "" && match == etag {
		c.Status(http.StatusNotModified)
		return
	}
	c.Header("ETag", etag)
	c.Header("Cache-Control", "private, max-age=0, must-revalidate")
	c.Data(http.StatusOK, protobufContentType, body)
}

func writeMapError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
	case errors.Is(err, ErrNotAuthorized):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to fetch map data"})
	}
}

// parseCells 解析 "cx_cy,cx_cy,..." 为 CellRef 列表（同一 lod）。去重 + 上限护栏。
func parseCells(lod int32, param string) ([]maptile.CellRef, error) {
	if param == "" {
		return nil, fmt.Errorf("missing cells")
	}
	parts := strings.Split(param, ",")
	if len(parts) > maxTileCellsPerRequest {
		return nil, fmt.Errorf("too many cells (max %d)", maxTileCellsPerRequest)
	}
	seen := make(map[maptile.CellRef]bool, len(parts))
	refs := make([]maptile.CellRef, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		xy := strings.SplitN(p, "_", 2)
		if len(xy) != 2 {
			return nil, fmt.Errorf("invalid cell %q (want cx_cy)", p)
		}
		cx, err := strconv.Atoi(xy[0])
		if err != nil {
			return nil, fmt.Errorf("invalid cell x in %q", p)
		}
		cy, err := strconv.Atoi(xy[1])
		if err != nil {
			return nil, fmt.Errorf("invalid cell y in %q", p)
		}
		ref := maptile.CellRef{LOD: lod, CellX: int32(cx), CellY: int32(cy)}
		if seen[ref] {
			continue
		}
		seen[ref] = true
		refs = append(refs, ref)
	}
	return refs, nil
}

func mapETag(version, scope string) string {
	h := fnv.New64a()
	_, _ = h.Write([]byte(version))
	_, _ = h.Write([]byte{0})
	_, _ = h.Write([]byte(scope))
	return fmt.Sprintf(`"%x"`, h.Sum64())
}

// mapBodyETag 由响应 body 内容算 ETag（读时派生端点用）：输出变 → ETag 必变，杜绝
// layoutVersion 不变时浏览器 304 复用旧 body 的陈旧缓存 bug。
func mapBodyETag(body []byte) string {
	h := fnv.New64a()
	_, _ = h.Write(body)
	return fmt.Sprintf(`"%x"`, h.Sum64())
}
