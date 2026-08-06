package layout

import "sort"

// 版本语义拆分（D9）：
//   - layout_affecting_version：仅当几何（坐标/地块/道路）变化时才顶高。
//     由 DecideRelayout 判定的非 TierNone 档驱动。
//   - annotation_version：术语册、符号注解等纯注解写入用。注解写入永不触发
//     重排、永不顶高 layout_affecting_version。
//
// 当前图谱侧尚无注解写入路径（注解存 PG 记忆），此处先把「布局版本只由几何
// 变化驱动」这条不变量固化在代码与决策函数里，为未来注解上图封死回归口子。
const (
	// VersionKindLayoutAffecting 标记影响布局几何的版本维度。
	VersionKindLayoutAffecting = "layout_affecting"
	// VersionKindAnnotation 标记纯注解版本维度（不触发重排）。
	VersionKindAnnotation = "annotation"
)

// RelayoutTier 是 diff 驱动的重排档位（D9）。
type RelayoutTier int

const (
	// TierNone：diff 为空 → 零动作，不重产、版本不变。
	TierNone RelayoutTier = iota
	// TierBlockInterior：日常档，档位内文件改动，仅地块内部变化，无社区几何变化。
	TierBlockInterior
	// TierAffectedCommunity：局部档，地块超容/新包 → 只重排受影响社区及相邻走廊。
	TierAffectedCommunity
	// TierFullRedraw：社区映射重合度 < 阈值 → 全图重排，UI 显式宣告重绘事件。
	TierFullRedraw
)

func (t RelayoutTier) String() string {
	switch t {
	case TierNone:
		return "none"
	case TierBlockInterior:
		return "block_interior"
	case TierAffectedCommunity:
		return "affected_community"
	case TierFullRedraw:
		return "full_redraw"
	default:
		return "unknown"
	}
}

// RelayoutDecision 是一次增量布局的判定结果。
type RelayoutDecision struct {
	Tier                RelayoutTier
	AffectedCommunities []string
	// RedrawEvent：true 表示因社区映射重合度过低触发的全图重绘，UI 需显式宣告
	//「代码结构重大变化，地图已重绘」（D9）。首次全量布局不算重绘事件。
	RedrawEvent bool
	Overlap     float64
	Reason      string
}

// DecideRelayout 先算 diff 再决定档位（D9 前提：没变就什么都不做）。
func DecideRelayout(changes IncrementalChangeSet, previous, current *Result, opts Options) RelayoutDecision {
	opts = opts.withDefaults()
	if previous == nil || len(previous.Nodes) == 0 {
		return RelayoutDecision{Tier: TierFullRedraw, Reason: "首次布局", Overlap: 0}
	}
	if isEmptyChangeSet(changes) {
		return RelayoutDecision{Tier: TierNone, Reason: "diff 为空，零动作"}
	}

	overlap := communityMappingOverlap(previous.Communities, current.Communities)
	if overlap < opts.RedrawOverlapThreshold {
		return RelayoutDecision{
			Tier:        TierFullRedraw,
			RedrawEvent: true,
			Overlap:     overlap,
			Reason:      "社区映射重合度低于阈值",
		}
	}

	affected := affectedCommunities(previous.Nodes, current.Nodes, changes)
	affectedKeys := sortedSetKeys(affected)

	if structuralPackageDelta(previous.Communities, current.Communities) > opts.StructuralPackageThreshold {
		return RelayoutDecision{
			Tier:                TierAffectedCommunity,
			AffectedCommunities: affectedKeys,
			Overlap:             overlap,
			Reason:              "包结构变化超阈值，局部重排受影响社区",
		}
	}

	// 仅有 modified、无 add/remove，且未触及社区集合 → 地块内部档。
	if len(changes.AddedNodeIDs) == 0 && len(changes.RemovedNodeIDs) == 0 {
		return RelayoutDecision{
			Tier:                TierBlockInterior,
			AffectedCommunities: affectedKeys,
			Overlap:             overlap,
			Reason:              "档位内文件改动，仅地块内部",
		}
	}

	return RelayoutDecision{
		Tier:                TierAffectedCommunity,
		AffectedCommunities: affectedKeys,
		Overlap:             overlap,
		Reason:              "新增/删除节点，局部重排受影响社区",
	}
}

func isEmptyChangeSet(c IncrementalChangeSet) bool {
	return len(c.AddedNodeIDs) == 0 && len(c.ModifiedNodeIDs) == 0 && len(c.RemovedNodeIDs) == 0
}

// communityMappingOverlap 计算前后两版社区的映射重合度（D9）：对每个旧社区，
// 找与之包成员重合最多的新社区，累计匹配包数 / 旧包总数。范围 [0,1]。
func communityMappingOverlap(previous, current []Community) float64 {
	prevPkgs := map[string]map[string]bool{}
	totalPrev := 0
	for _, c := range previous {
		set := map[string]bool{}
		for _, p := range c.PackageIDs {
			set[p] = true
			totalPrev++
		}
		prevPkgs[c.ID] = set
	}
	if totalPrev == 0 {
		return 1
	}
	curPkgs := make([]map[string]bool, 0, len(current))
	for _, c := range current {
		set := map[string]bool{}
		for _, p := range c.PackageIDs {
			set[p] = true
		}
		curPkgs = append(curPkgs, set)
	}

	matched := 0
	// 确定性：旧社区按 ID 排序后逐个匹配。
	prevIDs := make([]string, 0, len(prevPkgs))
	for id := range prevPkgs {
		prevIDs = append(prevIDs, id)
	}
	sort.Strings(prevIDs)
	for _, id := range prevIDs {
		ps := prevPkgs[id]
		best := 0
		for _, cs := range curPkgs {
			n := intersectCount(ps, cs)
			if n > best {
				best = n
			}
		}
		matched += best
	}
	return float64(matched) / float64(totalPrev)
}

func intersectCount(a, b map[string]bool) int {
	n := 0
	for k := range a {
		if b[k] {
			n++
		}
	}
	return n
}
