package layout

import "math"

// CommunityStreetGrid 在单个社区内铺街道路由网格（D4/D5 街道级避让）：文件街区为
// 障碍，街道 gutter / 社区边距可走。供瓦片产线物化区内街道时逐边正交 A*，补上 S1
// BuildEdgeRoute 用正交 L 未避建筑的债（设计 S2「两条债」之二）。按社区分治、网格
// 复用，单社区一张网格全员共用，规模有界。
type CommunityStreetGrid struct {
	grid         *routingGrid
	blockByID    map[string]Rect
	turnPenalty  float64
	cornerRadius float64
}

// NewCommunityStreetGrid 为一个社区（bounds = 社区地块 Rect）建街道网格。
// blocks 为该社区内文件街区，作为障碍。分辨率取 min(GridResolution, gutter/2)
// 保证相邻街区间至少留一格可走。
func NewCommunityStreetGrid(bounds Rect, blocks []FileBlock, opts Options) *CommunityStreetGrid {
	opts = opts.withDefaults()
	res := math.Min(opts.GridResolution, opts.StreetGutter/2)
	if res <= 0 {
		res = opts.GridResolution
	}
	// 走廊保障：街区间街道走廊 = StreetGutter，newGrid 按「走廊/3」钉死分辨率
	// 上限，保证 gutter 至少 3 格可走（与社区干道网格同一根本解）。
	g := newGrid(bounds, res, opts.StreetGutter)
	byID := make(map[string]Rect, len(blocks))
	for _, b := range blocks {
		// 建筑 footprint 设为障碍。正向内缩半格（+res/2）抵消 worldToCell 取整把
		// 边界向外吞半格的效应——否则在细分辨率（res=gutter/3）下，紧邻街区被
		// 取整外扩后会把整条 gutter 吞没，A* 找不到走廊而退化为兜底直连穿楼（与
		// 社区干道网格同一根本解）。
		g.blockRect(b.Rect, g.res/2)
		byID[b.FileID] = b.Rect
	}
	return &CommunityStreetGrid{
		grid:         g,
		blockByID:    byID,
		turnPenalty:  opts.TurnPenalty,
		cornerRadius: opts.CornerRadius,
	}
}

// RouteStreet 求 from→to 避开街区的正交街道折线。fromFile/toFile 为两端所属文件，
// 其街区临时解禁，让落在楼内的节点可进出；空字符串表示端点在街道上（如匝道口）。
// 障碍封死时兜底直连正交 L（仍是确定性几何）。
func (s *CommunityStreetGrid) RouteStreet(from, to [2]float64, fromFile, toFile string) Polyline {
	if s == nil || s.grid == nil {
		return orthogonalL(from, to)
	}
	allowA := s.blockByID[fromFile]
	allowB := s.blockByID[toFile]
	path := s.grid.route(from, to, allowA, allowB, s.turnPenalty)
	if len(path) == 0 {
		return orthogonalL(from, to)
	}
	return Polyline{Points: simplifyOrthogonal(path), CornerRadius: s.cornerRadius}
}

// MaterializedStreet 是产线物化的一条区内街道段，带端点文件用于「街道零穿楼」
// 契约（D10）。FromFile/ToFile 空表示该端在街道（匝道口）而非楼内。
type MaterializedStreet struct {
	CommunityID string
	FromFile    string
	ToFile      string
	Polyline    Polyline
}
