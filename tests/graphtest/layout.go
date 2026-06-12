package graphtest

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// AssertLayoutContract 断言地图布局固化产物满足正确性契约（ADR 0023 / 设计 D10）：
// 道路零穿楼、节点（街区/社区地块）零重叠。fail-closed——违例即 t.Fatal，
// 杜绝「算了不验」的假绿。tol 为几何容差（世界单位，传 0 即严格）。
func AssertLayoutContract(t *testing.T, result *layout.Result, tol float64) {
	t.Helper()
	if result == nil {
		t.Fatal("layout contract: nil result")
	}
	if err := layout.Validate(result, layout.ValidateOptions{Tolerance: tol}); err != nil {
		t.Fatalf("layout contract violated: %v", err)
	}
}

// AssertStreetsClearBuildings 断言瓦片产线物化的区内街道段满足「街道零穿楼」契约
// （ADR 0023 / 设计 D10，S2 扩展）：每条街道仅允许穿过自己两端文件街区。fail-closed。
func AssertStreetsClearBuildings(t *testing.T, streets []layout.MaterializedStreet, blocks []layout.FileBlock, tol float64) {
	t.Helper()
	if err := layout.ValidateStreetsClearBuildings(streets, blocks, tol); err != nil {
		t.Fatalf("street contract violated: %v", err)
	}
}
