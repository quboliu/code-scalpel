// Package elk 是 layout.Layouter 的 ELK 子进程实现（ADR 0023 修订 R / 设计 R-D4）。
//
// 走本仓 polyglot worker 既定模式：Go 把 LayoutGraph 编码成 LayoutRequest proto 喂给
// Node ELK CLI（deployments/docker/layout-elk）的 stdin，CLI 跑 elkjs（layered + 正交
// 端口边路由，按社区分治 + 顶层社区摆位）后把 LayoutResponse proto 写回 stdout，Go
// 解码成 layout.LayoutGeometry。ELK 在服务端预计算时跑一次（非浏览器、非每请求）。
//
// 全程响应 ctx 取消（exec.CommandContext 在 ctx Done 时杀子进程）+ 自带 timeout +
// stderr 捕获（失败可观测，不静默）。
package elk

import (
	"bytes"
	"context"
	"fmt"
	"log/slog"
	"os/exec"
	"strings"
	"time"

	"google.golang.org/protobuf/proto"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	maplayoutv1 "github.com/quboliu/code-scalpel/backend/proto/maplayout/v1"
)

// Config 配置 ELK CLI 子进程。
type Config struct {
	NodeCmd    string        // node 可执行（默认 "node"）
	ScriptPath string        // CLI 入口（默认 "/opt/layout-elk/index.js"）
	ProtoPath  string        // layout.proto 路径（透传给 CLI 的 LAYOUT_ELK_PROTO；空则 CLI 自行探测）
	Timeout    time.Duration // 单次布局超时（默认 5min）
}

// DefaultConfig 返回 layout-elk 镜像的生产默认值。
func DefaultConfig() Config {
	return Config{
		NodeCmd:    "node",
		ScriptPath: "/opt/layout-elk/index.js",
		Timeout:    5 * time.Minute,
	}
}

func withDefaults(cfg Config) Config {
	d := DefaultConfig()
	if cfg.NodeCmd == "" {
		cfg.NodeCmd = d.NodeCmd
	}
	if cfg.ScriptPath == "" {
		cfg.ScriptPath = d.ScriptPath
	}
	if cfg.Timeout <= 0 {
		cfg.Timeout = d.Timeout
	}
	return cfg
}

// Client 是 ELK 子进程布局器，实现 layout.Layouter。
type Client struct {
	cfg Config
}

// New 创建 ELK 布局子进程客户端。
func New(cfg Config) *Client {
	return &Client{cfg: withDefaults(cfg)}
}

var _ layout.Layouter = (*Client)(nil)

// Layout 把图结构喂给 ELK CLI 子进程，返回世界坐标几何。空图直接返回空几何（不起子进程）。
func (c *Client) Layout(ctx context.Context, graph layout.LayoutGraph) (*layout.LayoutGeometry, error) {
	if len(graph.Communities) == 0 {
		return &layout.LayoutGeometry{}, nil
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	req := toProtoRequest(graph)
	reqBytes, err := proto.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal layout request: %w", err)
	}

	runCtx, cancel := context.WithTimeout(ctx, c.cfg.Timeout)
	defer cancel()

	cmd := exec.CommandContext(runCtx, c.cfg.NodeCmd, c.cfg.ScriptPath, "--emit", "proto")
	cmd.Stdin = bytes.NewReader(reqBytes)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if c.cfg.ProtoPath != "" {
		cmd.Env = append(cmd.Environ(), "LAYOUT_ELK_PROTO="+c.cfg.ProtoPath)
	}

	if err := cmd.Run(); err != nil {
		if runCtx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("elk layout timed out after %s: %w%s", c.cfg.Timeout, runCtx.Err(), stderrSuffix(stderr.String()))
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, fmt.Errorf("run elk layout: %w%s", err, stderrSuffix(stderr.String()))
	}
	if msg := strings.TrimSpace(stderr.String()); msg != "" {
		slog.Warn("elk layout stderr", "msg", msg)
	}

	var resp maplayoutv1.LayoutResponse
	if err := proto.Unmarshal(stdout.Bytes(), &resp); err != nil {
		return nil, fmt.Errorf("unmarshal elk layout response (%d bytes): %w%s", stdout.Len(), err, stderrSuffix(stderr.String()))
	}
	return fromProtoResponse(&resp), nil
}

func toProtoRequest(g layout.LayoutGraph) *maplayoutv1.LayoutRequest {
	req := &maplayoutv1.LayoutRequest{
		Params: &maplayoutv1.LayoutParams{
			NodeSpacing:      g.Params.NodeSpacing,
			LayerSpacing:     g.Params.LayerSpacing,
			CommunityPadding: g.Params.CommunityPadding,
			CommunityGap:     g.Params.CommunityGap,
			CornerRadius:     g.Params.CornerRadius,
		},
	}
	for _, c := range g.Communities {
		ci := &maplayoutv1.CommunityInput{Id: c.ID, NodeCount: int32(c.NodeCount)}
		for _, f := range c.Files {
			ci.Files = append(ci.Files, &maplayoutv1.NodeInput{Id: f.ID, Width: f.Width, Height: f.Height})
		}
		for _, e := range c.IntraEdges {
			ci.IntraEdges = append(ci.IntraEdges, toProtoEdge(e))
		}
		req.Communities = append(req.Communities, ci)
	}
	for _, e := range g.InterEdges {
		req.InterEdges = append(req.InterEdges, toProtoEdge(e))
	}
	return req
}

func toProtoEdge(e layout.LayoutEdgeInput) *maplayoutv1.EdgeInput {
	return &maplayoutv1.EdgeInput{
		SourceId:      e.SourceID,
		TargetId:      e.TargetID,
		SemanticClass: e.SemanticClass,
		Weight:        int32(e.Weight),
	}
}

func fromProtoResponse(resp *maplayoutv1.LayoutResponse) *layout.LayoutGeometry {
	out := &layout.LayoutGeometry{}
	for _, c := range resp.GetContainers() {
		out.Containers = append(out.Containers, layout.LayoutContainer{
			ID:   c.GetId(),
			Rect: layout.Rect{X: c.GetX(), Y: c.GetY(), W: c.GetW(), H: c.GetH()},
		})
	}
	for _, n := range resp.GetNodes() {
		out.Nodes = append(out.Nodes, layout.LayoutPositionedNode{
			ID:          n.GetId(),
			CommunityID: n.GetCommunityId(),
			Rect:        layout.Rect{X: n.GetX(), Y: n.GetY(), W: n.GetW(), H: n.GetH()},
		})
	}
	for _, e := range resp.GetEdges() {
		flat := e.GetPoints()
		pts := make([][2]float64, 0, len(flat)/2)
		for i := 0; i+1 < len(flat); i += 2 {
			pts = append(pts, [2]float64{flat[i], flat[i+1]})
		}
		out.Edges = append(out.Edges, layout.EdgeRoute{
			SourceID:       e.GetSourceId(),
			TargetID:       e.GetTargetId(),
			SemanticClass:  e.GetSemanticClass(),
			CrossCommunity: e.GetCrossCommunity(),
			Points:         pts,
			SourcePort:     [2]float64{e.GetSourcePortX(), e.GetSourcePortY()},
			TargetPort:     [2]float64{e.GetTargetPortX(), e.GetTargetPortY()},
			Arrow:          int(e.GetArrow()),
			Weight:         int(e.GetWeight()),
			CommunityA:     e.GetCommunityA(),
			CommunityB:     e.GetCommunityB(),
		})
	}
	return out
}

func stderrSuffix(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	const max = 2000
	if len(s) > max {
		s = s[:max] + "…"
	}
	return ": " + s
}
