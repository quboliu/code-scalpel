package layout

import "math"

// streetMaxExpansions 是单对街道 A* 的探索数硬上限（设计 C）：超限即放弃精确避楼、
// 回退廉价正交折线。封死「大社区细网格单对最坏探索整张网格」的尾部成本——live 上
// 上万文件对里少数病态长/被封死的对，曾让单对 A* 跑满整张网格拖垮整条产线。
const streetMaxExpansions = 60_000

// CommunityStreetGrid 在单个社区内铺街道路由网格（D4/D5 街道级避让）：文件街区为
// 障碍，街道 gutter / 社区边距可走。供瓦片产线物化区内街道时逐边正交 A* 避楼，按
// 社区分治、网格复用，单社区一张网格全员共用，规模有界（newGridCapped 硬护栏）。
type CommunityStreetGrid struct {
	grid         *routingGrid
	blockByID    map[string]Rect
	turnPenalty  float64
	cornerRadius float64
	coarsened    bool
}

// NewCommunityStreetGrid 为一个社区（bounds = 社区地块 Rect）建街道网格。
// blocks 为该社区内文件街区，作为障碍。分辨率取 min(GridResolution, gutter/2)
// 保证相邻街区间至少留一格可走；hardCap 保证大社区网格规模有界（设计 D）。
func NewCommunityStreetGrid(bounds Rect, blocks []FileBlock, opts Options) *CommunityStreetGrid {
	opts = opts.withDefaults()
	res := math.Min(opts.GridResolution, opts.StreetGutter/2)
	if res <= 0 {
		res = opts.GridResolution
	}
	// 走廊保障：街区间街道走廊 = StreetGutter，newGrid 按「走廊/3」钉死分辨率
	// 上限，保证 gutter 至少 3 格可走（与社区干道网格同一根本解）。大社区网格超
	// maxGridCells 时硬护栏越过走廊上限继续粗化，规模有界优先（设计 D）。
	g, coarsened := newGridCapped(bounds, res, opts.StreetGutter, true)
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
		coarsened:    coarsened,
	}
}

// Coarsened 报告本网格是否触发了越过走廊上限的硬粗化（供可观测计数，设计 F）。
func (s *CommunityStreetGrid) Coarsened() bool { return s != nil && s.coarsened }

// RouteStreet 求 from→to 避开街区的正交街道折线。fromFile/toFile 为两端所属文件，
// 其街区临时解禁，让落在楼内的节点可进出；空字符串表示端点在街道上（如匝道口）。
// 障碍封死或 A* 探索超预算时兜底直连正交 L（仍是确定性几何）。返回 fellBack 标记
// 是否走了兜底（设计 C/F：兜底路径不进「街道零穿楼」契约，详见 builder 注释）。
func (s *CommunityStreetGrid) RouteStreet(from, to [2]float64, fromFile, toFile string) (Polyline, bool) {
	if s == nil || s.grid == nil {
		return orthogonalL(from, to), true
	}
	allowA := s.blockByID[fromFile]
	allowB := s.blockByID[toFile]
	path := s.grid.routeCapped(from, to, allowA, allowB, s.turnPenalty, streetMaxExpansions)
	if len(path) == 0 {
		return orthogonalL(from, to), true
	}
	return Polyline{Points: simplifyOrthogonal(path), CornerRadius: s.cornerRadius}, false
}

// MaterializedStreet 是产线物化的一条区内街道段，带端点文件用于「街道零穿楼」
// 契约（D10）。FromFile/ToFile 空表示该端在街道（匝道口）而非楼内。Fallback 表示
// 该段走了兜底正交 L（A* 探索超预算或被封死）——兜底几何可能穿楼，不纳入零穿楼契约
// （契约收敛为「A* 成功的街道零穿楼」，见 ValidateStreetsClearBuildings）。
type MaterializedStreet struct {
	CommunityID string
	FromFile    string
	ToFile      string
	Polyline    Polyline
	Fallback    bool
}
