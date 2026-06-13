package maptile

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// liveScaleGraph 造一个逼近 live dogfood 量级的多社区稠密图：数十个包（社区），
// 每包数十文件，文件间稠密跨文件调用 → 聚合出数千文件对，分布在大社区上、细网格
// （StreetGutter/3）—— 正是暴露「上万文件对 × 细网格 A*」性能回归的形状。
func liveScaleGraph(pkgs, filesPerPkg, fnPerFile int) layout.Graph {
	var nodes []layout.Node
	var edges []layout.Edge
	fileIDs := make([][]string, pkgs)
	for p := 0; p < pkgs; p++ {
		pkg := fmt.Sprintf("pkg/p%02d", p)
		nodes = append(nodes, layout.Node{ID: pkg, Kind: layout.KindPackage, Name: pkg, QualifiedName: pkg, PackageID: pkg})
		for f := 0; f < filesPerPkg; f++ {
			file := fmt.Sprintf("%s/file_%02d.go", pkg, f)
			fileIDs[p] = append(fileIDs[p], file)
			nodes = append(nodes, layout.Node{ID: "file:" + file, Kind: layout.KindFile, Name: file, PackageID: pkg, FileID: file, FilePath: file})
			for s := 0; s < fnPerFile; s++ {
				nodes = append(nodes, layout.Node{
					ID:            fmt.Sprintf("fn:%d:%d:%d", p, f, s),
					Kind:          layout.KindFunction,
					Name:          fmt.Sprintf("Fn%d", s),
					QualifiedName: fmt.Sprintf("%s.file%d.Fn%d", pkg, f, s),
					PackageID:     pkg, FileID: file, FilePath: file,
				})
			}
		}
	}
	// 稠密区内边：每个函数调用同包内若干别的文件的函数 → 大量文件对。
	fnOf := func(p, f, s int) string { return fmt.Sprintf("fn:%d:%d:%d", p, f, s) }
	for p := 0; p < pkgs; p++ {
		nf := len(fileIDs[p])
		for f := 0; f < nf; f++ {
			for s := 0; s < fnPerFile; s++ {
				// 连到同包内 6 个不同文件（制造稠密文件对）。
				for k := 1; k <= 6; k++ {
					tf := (f + k*3 + s) % nf
					if tf == f {
						continue
					}
					edges = append(edges, layout.Edge{
						SourceID: fnOf(p, f, s),
						TargetID: fnOf(p, tf, s%fnPerFile),
						Kind:     "CALLS", Weight: 1,
					})
				}
			}
		}
		// 跨包边：每包连下一个包。
		if p+1 < pkgs && len(fileIDs[p]) > 0 && len(fileIDs[p+1]) > 0 {
			edges = append(edges, layout.Edge{
				SourceID: fnOf(p, 0, 0), TargetID: fnOf(p+1, 0, 0), Kind: "CALLS", Weight: 1,
			})
		}
	}
	return layout.Graph{Nodes: nodes, Edges: edges}
}

func buildLiveScale(tb testing.TB) (*layout.Result, layout.Graph) {
	tb.Helper()
	g := liveScaleGraph(60, 70, 4)
	res, err := layout.Compute(context.Background(), g, layout.Options{})
	if err != nil {
		tb.Fatalf("layout.Compute: %v", err)
	}
	return res, g
}

func runLiveBuild(tb testing.TB, ctx context.Context, res *layout.Result, g layout.Graph) (*BuildOutput, error) {
	return Build(ctx, BuildInput{
		ProjectID:     "perf",
		LayoutVersion: "v1",
		Result:        res,
		Opts:          Options{},
	}, func(yield func(layout.Edge) error) error {
		for _, e := range g.Edges {
			if err := yield(e); err != nil {
				return err
			}
		}
		return nil
	})
}

// BenchmarkBuildLiveScale 量级 Build 耗时（优化前后对比的硬数据）。
func BenchmarkBuildLiveScale(b *testing.B) {
	res, g := buildLiveScale(b)
	b.Logf("communities=%d blocks=%d", len(res.Communities), len(res.Blocks))
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		out, err := runLiveBuild(b, context.Background(), res, g)
		if err != nil {
			b.Fatalf("Build: %v", err)
		}
		b.StopTimer()
		_ = out
		b.StartTimer()
	}
}

// TestBuildPerfLiveScale 性能回归门禁：live 量级 Build 必须 < 30s。
func TestBuildPerfLiveScale(t *testing.T) {
	if testing.Short() {
		t.Skip("perf gate skipped in -short")
	}
	if raceEnabled {
		t.Skip("perf gate skipped under -race (race instrumentation ~7x overhead 破坏时间断言)")
	}
	res, g := buildLiveScale(t)
	t.Logf("communities=%d blocks=%d", len(res.Communities), len(res.Blocks))
	start := time.Now()
	out, err := runLiveBuild(t, context.Background(), res, g)
	if err != nil {
		t.Fatalf("Build: %v", err)
	}
	elapsed := time.Since(start)
	t.Logf("Build elapsed=%s streets=%d fallback=%d coarsen=%d",
		elapsed, out.Stats.StreetCount, out.Stats.FallbackCount, out.Stats.CoarsenCount)
	if elapsed > 30*time.Second {
		t.Fatalf("Build too slow: %s > 30s", elapsed)
	}
}

// TestBuildRespectsContextCancel 堵根因 1：传一个已取消的 ctx，Build 必须秒级返回
// error 而非闷头跑完整条街道 A* 产线。
func TestBuildRespectsContextCancel(t *testing.T) {
	res, g := buildLiveScale(t)
	ctx, cancel := context.WithCancel(context.Background())
	cancel() // 立即取消
	start := time.Now()
	_, err := runLiveBuild(t, ctx, res, g)
	elapsed := time.Since(start)
	if err == nil {
		t.Fatal("expected error on cancelled ctx, got nil")
	}
	if elapsed > 5*time.Second {
		t.Fatalf("Build ignored ctx cancel: ran %s before returning", elapsed)
	}
	t.Logf("pre-cancelled Build returned in %s: %v", elapsed, err)

	// 二：超短 deadline 在产线运行中途到期，断言仍秒级返回 error（堵根因 1 的循环
	// 内取消路径，而非仅入口护栏）。
	dctx, dcancel := context.WithTimeout(context.Background(), time.Millisecond)
	defer dcancel()
	start = time.Now()
	_, err = runLiveBuild(t, dctx, res, g)
	elapsed = time.Since(start)
	if err == nil {
		t.Fatal("expected error on expiring ctx, got nil")
	}
	if elapsed > 5*time.Second {
		t.Fatalf("Build ignored mid-flight deadline: ran %s before returning", elapsed)
	}
	t.Logf("mid-flight deadline Build returned in %s: %v", elapsed, err)
}
