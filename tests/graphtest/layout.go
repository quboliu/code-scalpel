package graphtest

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// AssertLayoutContract 断言地图布局固化产物满足正确性契约（ADR 0023 修订 R / 设计 D10）：
// 节点（文件卡片/社区容器）零重叠 + 卡片落在容器内 + ELK 边路由正交。fail-closed——
// 违例即 t.Fatal，杜绝「算了不验」的假绿。tol 为几何容差（世界单位，传 0 即严格）。
func AssertLayoutContract(t *testing.T, result *layout.Result, tol float64) {
	t.Helper()
	if result == nil {
		t.Fatal("layout contract: nil result")
	}
	if err := layout.Validate(result, layout.ValidateOptions{Tolerance: tol}); err != nil {
		t.Fatalf("layout contract violated: %v", err)
	}
}
