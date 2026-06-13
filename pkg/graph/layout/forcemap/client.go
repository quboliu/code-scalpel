// Package forcemap 是 layout.Layouter 的力导向子进程实现（ADR 0023 修订三 / M1）。
//
// 走本仓 polyglot worker 既定模式（复用 elk/ 的子进程骨架，协议换成 JSON 免 protoc）：
// Go 把文件图（节点带社区归属 + 文件级无向边）编码成 JSON 喂给 Node CLI
// （deployments/docker/layout-forcemap）的 stdin，CLI 跑 ngraph.forcelayout（微观对每个
// 社区子图算文件局部坐标，宏观对社区图算社区中心）后把结果 JSON 写回 stdout，Go 解码成
// layout.ForceLayout。宏观去重叠打包在 Go 侧（layout/pack.go）。布局在服务端预计算时跑
// 一次（非浏览器、非每请求）。
//
// 全程响应 ctx 取消（exec.CommandContext 在 ctx Done 时杀子进程）+ 自带 timeout +
// stderr 捕获（失败可观测，不静默）。
package forcemap

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os/exec"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// Config 配置力导向 CLI 子进程。
type Config struct {
	NodeCmd    string        // node 可执行（默认 "node"）
	ScriptPath string        // CLI 入口（默认 "/opt/layout-forcemap/index.js"）
	Timeout    time.Duration // 单次布局超时（默认 5min）
}

// DefaultConfig 返回 layout-forcemap 镜像的生产默认值。
func DefaultConfig() Config {
	return Config{
		NodeCmd:    "node",
		ScriptPath: "/opt/layout-forcemap/index.js",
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

// Client 是力导向子进程布局器，实现 layout.Layouter。
type Client struct {
	cfg Config
}

// New 创建力导向布局子进程客户端。
func New(cfg Config) *Client {
	return &Client{cfg: withDefaults(cfg)}
}

var _ layout.Layouter = (*Client)(nil)

// ---- JSON 协议（与 deployments/docker/layout-forcemap/index.js 对齐）----

type reqNode struct {
	ID        string `json:"id"`
	Community string `json:"community"`
}

type reqEdge struct {
	Source string  `json:"source"`
	Target string  `json:"target"`
	Weight float64 `json:"weight"`
}

type reqParams struct {
	Seed         int64   `json:"seed"`
	Iterations   int     `json:"iterations"`
	CardW        float64 `json:"cardW"`
	CardH        float64 `json:"cardH"`
	Padding      float64 `json:"padding"`
	CommunityGap float64 `json:"communityGap"`
}

type request struct {
	Nodes  []reqNode `json:"nodes"`
	Edges  []reqEdge `json:"edges"`
	Params reqParams `json:"params"`
}

type respNode struct {
	ID        string  `json:"id"`
	Community string  `json:"community"`
	X         float64 `json:"x"`
	Y         float64 `json:"y"`
}

type respCommunity struct {
	ID      string  `json:"id"`
	W       float64 `json:"w"`
	H       float64 `json:"h"`
	CX      float64 `json:"cx"`
	CY      float64 `json:"cy"`
}

type response struct {
	Nodes       []respNode      `json:"nodes"`
	Communities []respCommunity `json:"communities"`
}

// Layout 把文件图喂给力导向 CLI 子进程，返回社区局部坐标 + 社区 bbox/中心。空图直接返回
// 空布局（不起子进程）。
func (c *Client) Layout(ctx context.Context, graph layout.ForceGraph) (*layout.ForceLayout, error) {
	if len(graph.Nodes) == 0 {
		return &layout.ForceLayout{}, nil
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	req := toRequest(graph)
	reqBytes, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal forcemap request: %w", err)
	}

	runCtx, cancel := context.WithTimeout(ctx, c.cfg.Timeout)
	defer cancel()

	cmd := exec.CommandContext(runCtx, c.cfg.NodeCmd, c.cfg.ScriptPath)
	cmd.Stdin = bytes.NewReader(reqBytes)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		if runCtx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("forcemap layout timed out after %s: %w%s", c.cfg.Timeout, runCtx.Err(), stderrSuffix(stderr.String()))
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, fmt.Errorf("run forcemap layout: %w%s", err, stderrSuffix(stderr.String()))
	}
	if msg := strings.TrimSpace(stderr.String()); msg != "" {
		slog.Warn("forcemap layout stderr", "msg", msg)
	}

	var resp response
	if err := json.Unmarshal(stdout.Bytes(), &resp); err != nil {
		return nil, fmt.Errorf("unmarshal forcemap layout response (%d bytes): %w%s", stdout.Len(), err, stderrSuffix(stderr.String()))
	}
	return fromResponse(&resp), nil
}

func toRequest(g layout.ForceGraph) request {
	req := request{
		Params: reqParams{
			Seed:         g.Params.Seed,
			Iterations:   g.Params.Iterations,
			CardW:        g.Params.CardW,
			CardH:        g.Params.CardH,
			Padding:      g.Params.Padding,
			CommunityGap: g.Params.CommunityGap,
		},
	}
	req.Nodes = make([]reqNode, 0, len(g.Nodes))
	for _, n := range g.Nodes {
		req.Nodes = append(req.Nodes, reqNode{ID: n.ID, Community: n.CommunityID})
	}
	req.Edges = make([]reqEdge, 0, len(g.Edges))
	for _, e := range g.Edges {
		req.Edges = append(req.Edges, reqEdge{Source: e.SourceID, Target: e.TargetID, Weight: e.Weight})
	}
	return req
}

func fromResponse(resp *response) *layout.ForceLayout {
	out := &layout.ForceLayout{}
	out.Nodes = make([]layout.ForcePositionedNode, 0, len(resp.Nodes))
	for _, n := range resp.Nodes {
		out.Nodes = append(out.Nodes, layout.ForcePositionedNode{
			ID:          n.ID,
			CommunityID: n.Community,
			X:           n.X,
			Y:           n.Y,
		})
	}
	out.Communities = make([]layout.ForceCommunity, 0, len(resp.Communities))
	for _, c := range resp.Communities {
		out.Communities = append(out.Communities, layout.ForceCommunity{
			ID:      c.ID,
			W:       c.W,
			H:       c.H,
			CenterX: c.CX,
			CenterY: c.CY,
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
