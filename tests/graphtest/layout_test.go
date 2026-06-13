package graphtest

import (
	"context"
	"fmt"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout/layouttest"
)

// TestLayoutContractOnSyntheticGraph 用一张多包多文件的合成图跑布局固化，
// 经 graphtest 单一契约入口断言「节点零重叠 + 卡片含于容器 + 边路由正交」（D10 修订 R）。
func TestLayoutContractOnSyntheticGraph(t *testing.T) {
	g := buildLayoutFixture(6, 4, 8)
	result, err := layout.Compute(context.Background(), g, layouttest.New(), layout.Options{})
	if err != nil {
		t.Fatalf("layout.Compute error: %v", err)
	}
	if len(result.Blocks) == 0 {
		t.Fatal("布局未产出卡片，契约无从断言")
	}
	AssertLayoutContract(t, result, 0)
}

// buildLayoutFixture 造一张 pkgCount 包、每包 filesPerPkg 文件、每文件 fnsPerFile
// 函数的图，包间稀疏调用以形成多社区 + 跨区边（产出干道）。
func buildLayoutFixture(pkgCount, filesPerPkg, fnsPerFile int) layout.Graph {
	var nodes []layout.Node
	var edges []layout.Edge
	fnIDs := map[string][]string{}
	for p := 0; p < pkgCount; p++ {
		pkg := fmt.Sprintf("pkg/%02d", p)
		for f := 0; f < filesPerPkg; f++ {
			file := fmt.Sprintf("%s/file_%02d.go", pkg, f)
			nodes = append(nodes, layout.Node{ID: "file:" + file, Kind: layout.KindFile, PackageID: pkg, FileID: file, FilePath: file})
			for fn := 0; fn < fnsPerFile; fn++ {
				id := fmt.Sprintf("fn:%02d_%02d_%02d", p, f, fn)
				nodes = append(nodes, layout.Node{ID: id, Kind: layout.KindFunction, PackageID: pkg, FileID: file, FilePath: file})
				fnIDs[pkg] = append(fnIDs[pkg], id)
			}
		}
	}
	// 包内稠密调用（内聚），包间稀疏（一条桥）形成社区结构。
	for p := 0; p < pkgCount; p++ {
		pkg := fmt.Sprintf("pkg/%02d", p)
		ids := fnIDs[pkg]
		for i := 0; i+1 < len(ids); i++ {
			edges = append(edges, layout.Edge{SourceID: ids[i], TargetID: ids[i+1], Kind: "CALLS", Weight: 1})
		}
		if p > 0 {
			prev := fnIDs[fmt.Sprintf("pkg/%02d", p-1)]
			if len(prev) > 0 && len(ids) > 0 {
				edges = append(edges, layout.Edge{SourceID: ids[0], TargetID: prev[0], Kind: "CALLS", Weight: 1})
			}
		}
	}
	return layout.Graph{Nodes: nodes, Edges: edges}
}
