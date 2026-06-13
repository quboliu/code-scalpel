package elk_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// dogfoodGraph 造一张逼近 dogfood 量级的多包多文件图：pkgs 个包、每包 filesPerPkg
// 文件、每文件 fnPerFile 函数，包内稠密 + 包间稀疏调用形成多社区。
func dogfoodGraph(pkgs, filesPerPkg, fnPerFile int) layout.Graph {
	var nodes []layout.Node
	var edges []layout.Edge
	fileFns := map[string][]string{}
	for p := 0; p < pkgs; p++ {
		pkg := fmt.Sprintf("pkg/%04d", p)
		nodes = append(nodes, layout.Node{ID: pkg, Kind: layout.KindPackage, Name: pkg, QualifiedName: pkg, PackageID: pkg})
		for f := 0; f < filesPerPkg; f++ {
			file := fmt.Sprintf("%s/file_%04d.go", pkg, f)
			nodes = append(nodes, layout.Node{ID: "file:" + file, Kind: layout.KindFile, Name: file, PackageID: pkg, FileID: file, FilePath: file})
			for s := 0; s < fnPerFile; s++ {
				id := fmt.Sprintf("fn:%04d:%04d:%02d", p, f, s)
				nodes = append(nodes, layout.Node{ID: id, Kind: layout.KindFunction, Name: id, QualifiedName: id, PackageID: pkg, FileID: file, FilePath: file})
				fileFns[file] = append(fileFns[file], id)
			}
		}
	}
	// 包内文件间稠密调用 + 包间稀疏桥。
	for p := 0; p < pkgs; p++ {
		pkg := fmt.Sprintf("pkg/%04d", p)
		var files []string
		for f := 0; f < filesPerPkg; f++ {
			files = append(files, fmt.Sprintf("%s/file_%04d.go", pkg, f))
		}
		for i := 0; i+1 < len(files); i++ {
			a := fileFns[files[i]]
			b := fileFns[files[i+1]]
			if len(a) > 0 && len(b) > 0 {
				edges = append(edges, layout.Edge{SourceID: a[0], TargetID: b[0], Kind: "CALLS", Weight: 1})
			}
		}
		if p > 0 {
			prevFile := fmt.Sprintf("pkg/%04d/file_0000.go", p-1)
			curFile := fmt.Sprintf("%s/file_0000.go", pkg)
			a := fileFns[curFile]
			b := fileFns[prevFile]
			if len(a) > 0 && len(b) > 0 {
				edges = append(edges, layout.Edge{SourceID: a[0], TargetID: b[0], Kind: "CALLS", Weight: 1})
			}
		}
	}
	return layout.Graph{Nodes: nodes, Edges: edges}
}

// TestELKLayoutDogfoodScale 是 ELK 全量布局性能门禁（D10：产线全量布局 < 5min）。
// 量级逼近 dogfood：~300 包、~21k 文件、~51k 节点。报告耗时 + 各计数。
func TestELKLayoutDogfoodScale(t *testing.T) {
	if testing.Short() {
		t.Skip("perf gate skipped in -short")
	}
	client := elkClient(t)
	// 300 包 × 70 文件 = 21000 文件；+ 21000×~1.4 函数 + 300 包 ≈ 51k 节点。
	g := dogfoodGraph(300, 70, 1)
	opts := layout.Options{}

	start := time.Now()
	res, err := layout.Compute(context.Background(), g, client, opts)
	if err != nil {
		t.Fatalf("layout.Compute (dogfood scale): %v", err)
	}
	elapsed := time.Since(start)
	t.Logf("dogfood-scale ELK layout: nodes=%d files=%d communities=%d edge_routes=%d elapsed=%s",
		res.Stats.NodeCount, res.Stats.FileCount, res.Stats.CommunityCount, res.Stats.EdgeRouteCount, elapsed)
	if err := layout.Validate(res, layout.ValidateOptions{Tolerance: 1e-3}); err != nil {
		t.Fatalf("dogfood-scale layout violates contract: %v", err)
	}
	if elapsed > 5*time.Minute {
		t.Fatalf("ELK layout too slow: %s > 5min (D10 产线门禁)", elapsed)
	}
}
