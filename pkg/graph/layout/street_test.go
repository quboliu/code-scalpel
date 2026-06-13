package layout

import "testing"

// 两个街区中间夹一个障碍街区，街道必须绕行——正交 A* 应避开，契约校验应通过。
func TestCommunityStreetGridAvoidsBuildings(t *testing.T) {
	bounds := Rect{X: 0, Y: 0, W: 1000, H: 600}
	blocks := []FileBlock{
		{FileID: "left", CommunityID: "c0", Rect: Rect{X: 50, Y: 250, W: 100, H: 100}},
		{FileID: "mid", CommunityID: "c0", Rect: Rect{X: 400, Y: 100, W: 200, H: 400}}, // 挡在中间
		{FileID: "right", CommunityID: "c0", Rect: Rect{X: 850, Y: 250, W: 100, H: 100}},
	}
	grid := NewCommunityStreetGrid(bounds, blocks, Options{})

	from := [2]float64{100, 300} // left 中心
	to := [2]float64{900, 300}   // right 中心
	poly, _ := grid.RouteStreet(from, to, "left", "right")
	if len(poly.Points) < 2 {
		t.Fatal("empty street route")
	}

	streets := []MaterializedStreet{
		{CommunityID: "c0", FromFile: "left", ToFile: "right", Polyline: poly},
	}
	if err := ValidateStreetsClearBuildings(streets, blocks, 1.0); err != nil {
		t.Fatalf("street should avoid mid building: %v", err)
	}
}

// 负向：一条直穿障碍的街道必须被契约校验抓出（fail-closed 自证有效）。
func TestValidateStreetsCatchesCrossing(t *testing.T) {
	blocks := []FileBlock{
		{FileID: "mid", CommunityID: "c0", Rect: Rect{X: 400, Y: 100, W: 200, H: 400}},
	}
	bad := []MaterializedStreet{
		{CommunityID: "c0", FromFile: "left", ToFile: "right",
			Polyline: Polyline{Points: [][2]float64{{100, 300}, {900, 300}}}}, // 直穿 mid
	}
	if err := ValidateStreetsClearBuildings(bad, blocks, 1.0); err == nil {
		t.Fatal("expected street-crossing violation, got nil")
	}
}
