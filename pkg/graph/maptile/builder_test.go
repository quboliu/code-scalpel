package maptile

import (
	"context"
	"fmt"
	"testing"

	"google.golang.org/protobuf/proto"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// fixtureGraph 造一个多社区小图：3 个包，每包数个文件 + 函数，含跨包调用。
func fixtureGraph() layout.Graph {
	var nodes []layout.Node
	var edges []layout.Edge
	pkgs := []string{"pkg/a", "pkg/b", "pkg/c"}
	for _, pkg := range pkgs {
		nodes = append(nodes, layout.Node{ID: pkg, Kind: layout.KindPackage, Name: pkg, QualifiedName: pkg, PackageID: pkg})
		for f := 0; f < 4; f++ {
			file := fmt.Sprintf("%s/file_%d.go", pkg, f)
			nodes = append(nodes, layout.Node{ID: "file:" + file, Kind: layout.KindFile, Name: file, PackageID: pkg, FileID: file, FilePath: file})
			for s := 0; s < 5; s++ {
				nodes = append(nodes, layout.Node{
					ID:            fmt.Sprintf("fn:%s:%d:%d", pkg, f, s),
					Kind:          layout.KindFunction,
					Name:          fmt.Sprintf("Fn%d%d", f, s),
					QualifiedName: fmt.Sprintf("%s.Fn%d%d", pkg, f, s),
					PackageID:     pkg, FileID: file, FilePath: file,
				})
			}
		}
	}
	// 区内 + 跨区调用边。
	for i := 0; i < len(nodes); i++ {
		if nodes[i].Kind != layout.KindFunction {
			continue
		}
		dst := nodes[(i*7+3)%len(nodes)]
		if dst.Kind != layout.KindFunction {
			continue
		}
		edges = append(edges, layout.Edge{SourceID: nodes[i].ID, TargetID: dst.ID, Kind: "CALLS", Weight: 1})
	}
	return layout.Graph{Nodes: nodes, Edges: edges}
}

func buildFixture(t *testing.T) (*layout.Result, *BuildOutput) {
	t.Helper()
	g := fixtureGraph()
	res, err := layout.Compute(context.Background(), g, layout.Options{})
	if err != nil {
		t.Fatalf("layout.Compute: %v", err)
	}
	out, err := Build(BuildInput{
		ProjectID:     "proj-1",
		LayoutVersion: "v1",
		Result:        res,
		Opts:          Options{CollectStreets: true},
	}, func(yield func(layout.Edge) error) error {
		for _, e := range g.Edges {
			if err := yield(e); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("maptile.Build: %v", err)
	}
	return res, out
}

func TestBuildProducesManifestAndTiles(t *testing.T) {
	res, out := buildFixture(t)

	if out.Manifest == nil {
		t.Fatal("nil manifest")
	}
	if out.Manifest.GetLayoutVersion() != "v1" {
		t.Fatalf("manifest version = %q", out.Manifest.GetLayoutVersion())
	}
	if len(out.Manifest.GetLods()) != 3 {
		t.Fatalf("expected 3 lods, got %v", out.Manifest.GetLods())
	}
	low := out.Manifest.GetLowClarity()
	if len(low.GetCommunityId()) == 0 {
		t.Fatal("low clarity layer has no communities")
	}
	if len(low.GetCommunityId()) != len(res.Communities) {
		t.Fatalf("low clarity communities=%d, want %d", len(low.GetCommunityId()), len(res.Communities))
	}
	if len(out.Tiles) == 0 {
		t.Fatal("no tiles produced")
	}

	// LOD2 至少有一个瓦片带文件街区节点。
	var z2Nodes, z2Roads int
	for _, tl := range out.Tiles {
		if tl.GetLod() == LODBlock {
			z2Nodes += len(tl.GetNodes().GetId())
			z2Roads += len(tl.GetRoads().GetWidth())
		}
	}
	if z2Nodes == 0 {
		t.Fatal("no z2 file-block nodes")
	}
	if z2Roads == 0 {
		t.Fatal("no z2 roads materialized")
	}

	// manifest cell_index 与瓦片集合一致。
	indexed := 0
	for _, ci := range out.Manifest.GetCellIndex() {
		indexed += len(ci.GetCellX())
	}
	if indexed != len(out.Tiles) {
		t.Fatalf("cell_index entries=%d, tiles=%d", indexed, len(out.Tiles))
	}
}

func TestBuildStreetContractZeroCrossBuilding(t *testing.T) {
	res, out := buildFixture(t)
	if len(out.Streets) == 0 {
		t.Fatal("no streets collected")
	}
	// 布局自身契约 + 街道零穿楼契约（直接调 layout 校验，避免 graphtest→neo4j→maptile 环）。
	if err := layout.Validate(res, layout.ValidateOptions{Tolerance: 1e-6}); err != nil {
		t.Fatalf("layout contract violated: %v", err)
	}
	if err := layout.ValidateStreetsClearBuildings(out.Streets, res.Blocks, 1.0); err != nil {
		t.Fatalf("street contract violated: %v", err)
	}
}

func TestBuildDeterministic(t *testing.T) {
	_, a := buildFixture(t)
	_, b := buildFixture(t)

	ma, _ := proto.Marshal(a.Manifest)
	mb, _ := proto.Marshal(b.Manifest)
	if string(ma) != string(mb) {
		t.Fatal("manifest not deterministic")
	}
	if len(a.Tiles) != len(b.Tiles) {
		t.Fatalf("tile count differs: %d vs %d", len(a.Tiles), len(b.Tiles))
	}
	for i := range a.Tiles {
		ta, _ := proto.Marshal(a.Tiles[i])
		tb, _ := proto.Marshal(b.Tiles[i])
		if string(ta) != string(tb) {
			t.Fatalf("tile %d not deterministic", i)
		}
	}
}
