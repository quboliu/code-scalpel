package elk_test

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout/elk"
)

// repoRoot 从本测试文件定位仓库根（pkg/graph/layout/elk → 上 4 级）。
func repoRoot(t *testing.T) string {
	t.Helper()
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("cannot resolve caller")
	}
	return filepath.Clean(filepath.Join(filepath.Dir(file), "..", "..", "..", ".."))
}

// elkClient 构造指向真实已构建 CLI 的客户端；node 或 dist 缺失时 t.Skip（子进程
// 工具链未就绪是环境限制，非静默假绿——CI 自托管 runner 装了 node 会真跑）。
func elkClient(t *testing.T) layout.Layouter {
	t.Helper()
	root := repoRoot(t)
	script := filepath.Join(root, "deployments/docker/layout-elk/dist/index.js")
	protoPath := filepath.Join(root, "proto/maplayout/v1/layout.proto")
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("node not in PATH; build/run layout-elk requires Node")
	}
	if _, err := os.Stat(script); err != nil {
		t.Skipf("layout-elk not built (%s); run: npm --prefix deployments/docker/layout-elk install && npm --prefix deployments/docker/layout-elk run build", script)
	}
	return elk.New(elk.Config{NodeCmd: "node", ScriptPath: script, ProtoPath: protoPath, Timeout: 60 * time.Second})
}

func fixtureGraph() layout.LayoutGraph {
	return layout.LayoutGraph{
		Params: layout.LayoutParams{NodeSpacing: 60, LayerSpacing: 80, CommunityPadding: 48, CommunityGap: 160, CornerRadius: 12},
		Communities: []layout.LayoutCommunityInput{
			{
				ID: "c0000", NodeCount: 4,
				Files: []layout.LayoutNodeInput{
					{ID: "c0/f0", Width: 220, Height: 96}, {ID: "c0/f1", Width: 220, Height: 96},
					{ID: "c0/f2", Width: 220, Height: 96}, {ID: "c0/f3", Width: 220, Height: 96},
				},
				IntraEdges: []layout.LayoutEdgeInput{
					{SourceID: "c0/f0", TargetID: "c0/f1", SemanticClass: "call", Weight: 3},
					{SourceID: "c0/f1", TargetID: "c0/f2", SemanticClass: "structure", Weight: 1},
					{SourceID: "c0/f0", TargetID: "c0/f3", SemanticClass: "type", Weight: 2},
				},
			},
			{
				ID: "c0001", NodeCount: 3,
				Files: []layout.LayoutNodeInput{
					{ID: "c1/f0", Width: 220, Height: 96}, {ID: "c1/f1", Width: 220, Height: 96}, {ID: "c1/f2", Width: 220, Height: 96},
				},
				IntraEdges: []layout.LayoutEdgeInput{{SourceID: "c1/f0", TargetID: "c1/f1", SemanticClass: "call", Weight: 1}},
			},
		},
		InterEdges: []layout.LayoutEdgeInput{{SourceID: "c0000", TargetID: "c0001", SemanticClass: "call", Weight: 5}},
	}
}

// geometryToResult 把 ELK 几何包成 Result 以复用 layout.Validate 真实契约。
func geometryToResult(geom *layout.LayoutGeometry) *layout.Result {
	res := &layout.Result{Nodes: map[string]layout.PositionedNode{}}
	for _, c := range geom.Containers {
		res.Communities = append(res.Communities, layout.Community{ID: c.ID, Bounds: c.Rect})
	}
	for _, n := range geom.Nodes {
		res.Blocks = append(res.Blocks, layout.FileBlock{FileID: n.ID, CommunityID: n.CommunityID, Rect: n.Rect})
	}
	res.EdgeRoutes = geom.Edges
	return res
}

func TestELKLayoutContract(t *testing.T) {
	client := elkClient(t)
	geom, err := client.Layout(context.Background(), fixtureGraph())
	if err != nil {
		t.Fatalf("ELK Layout: %v", err)
	}
	if len(geom.Containers) != 2 {
		t.Fatalf("containers = %d, want 2", len(geom.Containers))
	}
	if len(geom.Nodes) != 7 {
		t.Fatalf("file nodes = %d, want 7", len(geom.Nodes))
	}
	if len(geom.Edges) < 4 {
		t.Fatalf("routed edges = %d, want >=4", len(geom.Edges))
	}
	// 真实契约：节点零重叠 + 卡片含于容器 + 边路由正交（D10 修订 R）。
	if err := layout.Validate(geometryToResult(geom), layout.ValidateOptions{Tolerance: 1e-3}); err != nil {
		t.Fatalf("ELK geometry violates layout contract: %v", err)
	}
	// 至少一条社区间边，带字典序 community pair。
	cross := 0
	for _, e := range geom.Edges {
		if e.CrossCommunity {
			cross++
			if e.CommunityA == "" || e.CommunityB == "" || e.CommunityA > e.CommunityB {
				t.Fatalf("cross edge bad community pair: %+v", e)
			}
		}
	}
	if cross < 1 {
		t.Fatal("expected at least 1 cross-community edge")
	}
}

// TestELKLayoutDeterministic 确定性：同输入多次跑产出字节级一致（-count=10 友好）。
func TestELKLayoutDeterministic(t *testing.T) {
	client := elkClient(t)
	g := fixtureGraph()
	first, err := client.Layout(context.Background(), g)
	if err != nil {
		t.Fatalf("ELK Layout run 0: %v", err)
	}
	for i := 1; i < 5; i++ {
		got, err := client.Layout(context.Background(), g)
		if err != nil {
			t.Fatalf("ELK Layout run %d: %v", i, err)
		}
		if !reflect.DeepEqual(first, got) {
			t.Fatalf("ELK layout non-deterministic on run %d", i)
		}
	}
}

// TestELKLayoutContextCancel：已取消的 ctx 必须让 Layout 尽早返回 error，不闷头跑子进程。
func TestELKLayoutContextCancel(t *testing.T) {
	client := elkClient(t)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := client.Layout(ctx, fixtureGraph()); err == nil {
		t.Fatal("expected error on cancelled context, got nil")
	}
}
