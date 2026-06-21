package neo4j

import (
	"context"
	"fmt"
	"path"
	"sort"
	"strconv"
	"strings"
	"sync"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// CodeDisplayProjection 是 Cards code 视图专属的"有预算的展示投影"读模型（task
// 202606201505）。它**不复用** KnowledgeGraph 的取数（knowledge_facts.go 的 typeOrder
// 类型偏置 + 2000 上限会把函数/方法挤掉，造成 native 结构图零方法零调用）。
//
// 投影语义（03-design 定案）：
//   - 节点：全部内部 Package（含 File 子节点者）+ 全部 File + anchored 内部符号
//     （有 file/start_line、属于 codeSymbolLabels 白名单、非 Deleted）。去掉 typeOrder 偏置。
//   - 符号↔符号边：CALLS / RETURNS / IMPLEMENTS / EMBEDS / EXTENDS / OVERRIDES（复用 ReadProjectRelEdges 的房间级语义）。
//   - IMPORTS **不当 symbol relation**：聚合成 package→package 依赖（internal→internal）。
//   - 分层采样：anchored 符号总数 ≤ MaxSymbolsTotal 返全量；超限则保全 package/file，
//     按包 top-K（MaxSymbolsPerPackage）采样，displayDegree 用本次读出的边**在内存算**。
//   - 诊断必带：role/edge 的 available/returned、budget、truncated、节点级 selectionReason。

// codeSymbolLabels 是 anchored 符号白名单（去掉 typeOrder 偏置后用集合保留）。
// 排除 Field/Parameter/Result/BasicBlock/TypeParam（过细/非房间级）与 Package/Module/File/Directory。
var codeSymbolLabels = []string{
	"Function",
	"Method",
	"Class",
	"Struct",
	"Interface",
	"Enum",
	"NamedType",
	"TypeAlias",
	"Constant",
	"Variable",
}

const (
	defaultCodeMaxSymbolsTotal      = 10000
	defaultCodeMaxSymbolsPerPackage = 128
	defaultCodeMinSymbolsPerPackage = 20
	// codeDisplayPolicyVersion 是采样/选取策略版本，进 cache key + 诊断，策略改了即失效旧缓存。
	codeDisplayPolicyVersion = "code-projection-v1"

	// selectionReason 取值（节点级诊断，前端 WarningBanner / 采样可视化用）。
	codeSelectionAll        = "all"         // 未截断或整包保留
	codeSelectionTopDegree  = "top_degree"  // 截断包内按 displayDegree 排进 top-K
	codeSelectionEntrypoint = "entrypoint"  // 截断包内因 exported（可靠字段）被 boost 保留
	codeSelectionPackageMin = "package_min" // 截断包内为满足每包最小代表数保留
)

// CodeDisplayBudget 是投影预算（进 cache key + 响应诊断）。
type CodeDisplayBudget struct {
	MaxSymbolsTotal      int
	MaxSymbolsPerPackage int
	MinSymbolsPerPackage int
	PolicyVersion        string
}

// DefaultCodeDisplayBudget 返回 v1 初始预算。
func DefaultCodeDisplayBudget() CodeDisplayBudget {
	return CodeDisplayBudget{
		MaxSymbolsTotal:      defaultCodeMaxSymbolsTotal,
		MaxSymbolsPerPackage: defaultCodeMaxSymbolsPerPackage,
		MinSymbolsPerPackage: defaultCodeMinSymbolsPerPackage,
		PolicyVersion:        codeDisplayPolicyVersion,
	}
}

// Signature 返回预算的确定性签名，供上层拼 cache key（预算变 → 缓存失效）。
func (b CodeDisplayBudget) Signature() string {
	return fmt.Sprintf("%d-%d-%d-%s", b.MaxSymbolsTotal, b.MaxSymbolsPerPackage, b.MinSymbolsPerPackage, b.PolicyVersion)
}

func (b CodeDisplayBudget) normalized() CodeDisplayBudget {
	out := b
	if out.MaxSymbolsTotal <= 0 {
		out.MaxSymbolsTotal = defaultCodeMaxSymbolsTotal
	}
	if out.MaxSymbolsPerPackage <= 0 {
		out.MaxSymbolsPerPackage = defaultCodeMaxSymbolsPerPackage
	}
	if out.MinSymbolsPerPackage < 0 {
		out.MinSymbolsPerPackage = 0
	}
	if out.MinSymbolsPerPackage > out.MaxSymbolsPerPackage {
		out.MinSymbolsPerPackage = out.MaxSymbolsPerPackage
	}
	if strings.TrimSpace(out.PolicyVersion) == "" {
		out.PolicyVersion = codeDisplayPolicyVersion
	}
	return out
}

// PackageDependency 是聚合后的 package→package 依赖（IMPORTS 聚合，端点 = 原始 package 节点 id）。
// 上层 builder 再把原始 id 归一成干净分组 id（pkg/agent 等）并合并计数。
type PackageDependency struct {
	SourceID string
	TargetID string
	Count    int
}

// CodeProjectionCount 是某个 role / edgeType 的可用 vs 返回计数（诊断）。
type CodeProjectionCount struct {
	Available int
	Returned  int
}

// CodeDisplayProjection 是投影读模型的结构化结果，供 BuildCardsUaCodeGraph 组装 DTO。
type CodeDisplayProjection struct {
	// Nodes = 全部内部 Package + 全部 File + 采样后保留的 anchored 符号节点。
	Nodes []Node
	// RelationEdges = symbol↔symbol（CALLS/RETURNS/IMPLEMENTS/EMBEDS/EXTENDS/OVERRIDES），已按 selected 符号集做诱导。
	RelationEdges []RelEdge
	// PackageImports = internal→internal package 依赖（原始 package id），供 builder 归一。
	PackageImports []PackageDependency
	// 成员映射（原始 package id）：让 builder 用显式映射而非边诱导猜测层级。
	SymbolPackage map[string]string // symbolID -> raw packageID
	SymbolFile    map[string]string // symbolID -> fileID
	FilePackage   map[string]string // fileID    -> raw packageID
	// DisplayDegree = 本次读出的 anchored 关系边在内存算的度（symbolID -> 度）。
	DisplayDegree map[string]int
	// 节点级 selectionReason（仅 symbol；package/file 由 builder 视作 all）。
	SelectionReason map[string]string

	// 诊断。
	Budget          CodeDisplayBudget
	Truncated       bool
	RoleTotals      map[string]CodeProjectionCount // package/file/symbol
	EdgeTotals      map[string]CodeProjectionCount // calls/returns/implements/embeds/extends/overrides
	ImportAvailable int                            // 全部 internal-source IMPORTS（含外部目标），供 builder 算 dependency.available
}

// rawCodeProjection 是从 Neo4j 读出的未加工数据（纯 I/O 产物），交给纯函数 assembleCodeDisplayProjection。
type rawCodeProjection struct {
	packages       []Node
	files          []Node
	fileByPath     map[string]string // file 路径属性 -> fileID
	filePackage    map[string]string // fileID -> raw packageID
	internalPkgIDs map[string]bool
	symbols        []projectedSymbol
	relations      []RelEdge
	imports        []rawImport // src 内部，dst 任意 package
}

type projectedSymbol struct {
	node      Node
	id        string
	name      string
	file      string
	startLine int
	loc       int
	exported  bool
}

type rawImport struct {
	src string
	dst string
}

// ReadCodeDisplayProjection 读取并组装 code 视图专属投影。Neo4j 仍是唯一真相源；
// 所有读 fail-closed（任一读失败即返回错误，绝不静默降级吞掉 CALLS/方法——那正是要修的 bug）。
func (c *Client) ReadCodeDisplayProjection(ctx context.Context, projectID string, budget CodeDisplayBudget) (*CodeDisplayProjection, error) {
	budget = budget.normalized()

	var (
		packages    []Node
		files       []Node
		membership  []packageFilePair
		symbolNodes []Node
		relations   []RelEdge
		imports     []rawImport

		pkgErr, fileErr, memErr, symErr, relErr, impErr error
		wg                                              sync.WaitGroup
	)
	wg.Add(6)
	go func() { defer wg.Done(); packages, pkgErr = c.readInternalPackages(ctx, projectID) }()
	go func() { defer wg.Done(); files, fileErr = c.readProjectFiles(ctx, projectID) }()
	go func() { defer wg.Done(); membership, memErr = c.readPackageFileMembership(ctx, projectID) }()
	go func() { defer wg.Done(); symbolNodes, symErr = c.readAnchoredSymbolNodes(ctx, projectID) }()
	go func() { defer wg.Done(); relations, relErr = c.ReadProjectRelEdges(ctx, projectID) }()
	go func() { defer wg.Done(); imports, impErr = c.readInternalSourceImports(ctx, projectID) }()
	wg.Wait()

	for _, err := range []error{pkgErr, fileErr, memErr, symErr, relErr, impErr} {
		if err != nil {
			return nil, err
		}
	}

	raw := rawCodeProjection{
		packages:       packages,
		files:          files,
		fileByPath:     fileByPathIndex(files),
		filePackage:    map[string]string{},
		internalPkgIDs: map[string]bool{},
		symbols:        projectedSymbolsFromNodes(symbolNodes),
		relations:      relations,
		imports:        imports,
	}
	for _, m := range membership {
		raw.filePackage[m.fileID] = m.packageID
		raw.internalPkgIDs[m.packageID] = true
	}
	for _, pkg := range packages {
		raw.internalPkgIDs[pkg.ID] = true
	}

	return assembleCodeDisplayProjection(raw, budget), nil
}

type packageFilePair struct {
	packageID string
	fileID    string
}

// readInternalPackages 取所有"内部" Package/Module 节点：内部 = 至少 CONTAINS 一个 File。
// 外部 package（stdlib/三方，只作 IMPORTS 目标、无 File 子节点）不作节点（它们聚合进依赖边）。
func (c *Client) readInternalPackages(ctx context.Context, projectID string) ([]Node, error) {
	query := `
		MATCH (n:Entity {project_id: $projectId})
		WHERE NOT n:Deleted
		  AND (n:Package OR n:Module)
		  AND n.id IS NOT NULL AND trim(toString(n.id)) <> ''
		  AND EXISTS { MATCH (n)-[:CONTAINS]->(:File {project_id: $projectId}) }
		RETURN n
	`
	return c.readNodeList(ctx, query, map[string]any{"projectId": projectID})
}

// readProjectFiles 取所有内部 File 节点（源码文件天然内部）。
func (c *Client) readProjectFiles(ctx context.Context, projectID string) ([]Node, error) {
	query := `
		MATCH (n:File {project_id: $projectId})
		WHERE NOT n:Deleted
		  AND n.id IS NOT NULL AND trim(toString(n.id)) <> ''
		RETURN n
	`
	return c.readNodeList(ctx, query, map[string]any{"projectId": projectID})
}

// readAnchoredSymbolNodes 取 anchored 内部符号：有 file+start_line、属白名单 label、非 Deleted。
// 去掉 knowledge_facts 的 typeOrder 类型偏置——函数/方法与类型平权，由后续预算决定取舍。
func (c *Client) readAnchoredSymbolNodes(ctx context.Context, projectID string) ([]Node, error) {
	query := `
		MATCH (n:Entity {project_id: $projectId})
		WHERE NOT n:Deleted
		  AND n.id IS NOT NULL AND trim(toString(n.id)) <> ''
		  AND n.file IS NOT NULL AND n.file <> ''
		  AND n.start_line IS NOT NULL
		  AND any(label IN labels(n) WHERE label IN $symbolLabels)
		RETURN n
	`
	return c.readNodeList(ctx, query, map[string]any{
		"projectId":    projectID,
		"symbolLabels": codeSymbolLabels,
	})
}

// readPackageFileMembership 取 package→file 归属（CONTAINS），供 file/symbol 归包。
func (c *Client) readPackageFileMembership(ctx context.Context, projectID string) ([]packageFilePair, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (pkg:Entity {project_id: $projectId})-[:CONTAINS]->(f:File {project_id: $projectId})
			WHERE (pkg:Package OR pkg:Module) AND NOT pkg:Deleted AND NOT f:Deleted
			  AND pkg.id IS NOT NULL AND f.id IS NOT NULL
			RETURN DISTINCT toString(pkg.id) AS pkgId, toString(f.id) AS fileId
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		pairs := make([]packageFilePair, 0)
		for cursor.Next(ctx) {
			r := cursor.Record()
			pkgID, fileID := getRecordString(r, "pkgId"), getRecordString(r, "fileId")
			if pkgID == "" || fileID == "" {
				continue
			}
			pairs = append(pairs, packageFilePair{packageID: pkgID, fileID: fileID})
		}
		return pairs, cursor.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("code projection membership query failed: %w", err)
	}
	return out.([]packageFilePair), nil
}

// readInternalSourceImports 取所有"内部 package 作为来源"的 IMPORTS（目标可内可外）。
// dst 是否内部由调用方用 internalPkgIDs 判定，从而既能聚合 internal→internal 依赖，
// 又能在诊断里如实呈现被丢弃的外部 import 数（available vs returned）。
func (c *Client) readInternalSourceImports(ctx context.Context, projectID string) ([]rawImport, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Package {project_id: $projectId})-[:IMPORTS]->(b:Package {project_id: $projectId})
			WHERE NOT a:Deleted AND NOT b:Deleted AND a.id <> b.id
			  AND EXISTS { MATCH (a)-[:CONTAINS]->(:File {project_id: $projectId}) }
			RETURN toString(a.id) AS src, toString(b.id) AS dst
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		imports := make([]rawImport, 0)
		for cursor.Next(ctx) {
			r := cursor.Record()
			src, dst := getRecordString(r, "src"), getRecordString(r, "dst")
			if src == "" || dst == "" {
				continue
			}
			imports = append(imports, rawImport{src: src, dst: dst})
		}
		return imports, cursor.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("code projection imports query failed: %w", err)
	}
	return out.([]rawImport), nil
}

// readNodeList 跑一个返回单列 `n`（节点）的查询，映射成 []Node（去重 by id）。
func (c *Client) readNodeList(ctx context.Context, query string, params map[string]any) ([]Node, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		nodes := make([]Node, 0)
		seen := map[string]struct{}{}
		for cursor.Next(ctx) {
			record := cursor.Record()
			nodeVal, _ := record.Get("n")
			node, ok := nodeVal.(neo4j.Node)
			if !ok {
				continue
			}
			mapped := mapNeo4jNode(node)
			if strings.TrimSpace(mapped.ID) == "" {
				continue
			}
			if _, ok := seen[mapped.ID]; ok {
				continue
			}
			seen[mapped.ID] = struct{}{}
			nodes = append(nodes, mapped)
		}
		return nodes, cursor.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("code projection node query failed: %w", err)
	}
	return out.([]Node), nil
}

// fileByPathIndex 把 File 节点按其"路径属性"建索引（路径 -> fileID），供 symbol.file 精确等值
// anchoring。键表 first-non-empty 语义做到语言无关：Go/TS worker 把全路径写在 `file`（File.name
// 只是 basename，永不被取到 → 零回归、无 basename 污染）；joern 系（rust/cpp/c/python）把 `file`/
// `file_path`/`path` 留空、全路径写在 `name`，故回退到 `name`。两类 worker 的 symbol.file 与对应
// File 路径属性载体一致（同一 worker 产出），精确等值即可匹配（已 cypher 实测各语言 100% 覆盖）。
func fileByPathIndex(files []Node) map[string]string {
	idx := make(map[string]string, len(files))
	for _, f := range files {
		fpath := codeStringProp(f.Properties, "file", "file_path", "path", "name")
		if fpath == "" {
			continue
		}
		// 同路径多文件节点（异常）取字典序最小 id，保持确定性。
		if existing, ok := idx[fpath]; !ok || f.ID < existing {
			idx[fpath] = f.ID
		}
	}
	return idx
}

func projectedSymbolsFromNodes(nodes []Node) []projectedSymbol {
	out := make([]projectedSymbol, 0, len(nodes))
	for _, n := range nodes {
		start := codeIntProp(n.Properties, "start_line", "line_start", "startLine")
		end := codeIntProp(n.Properties, "end_line", "line_end", "endLine")
		loc := codeIntProp(n.Properties, "loc", "lines", "line_count")
		if loc <= 0 && end >= start && start > 0 {
			loc = end - start + 1
		}
		out = append(out, projectedSymbol{
			node:      n,
			id:        n.ID,
			name:      symbolSortName(n),
			file:      codeStringProp(n.Properties, "file", "file_path", "path"),
			startLine: start,
			loc:       loc,
			exported:  codeBoolProp(n.Properties, "exported"),
		})
	}
	return out
}

func symbolSortName(n Node) string {
	if v := codeStringProp(n.Properties, "qualified_name", "full_name"); v != "" {
		return v
	}
	if v := strings.TrimSpace(n.Name); v != "" {
		return v
	}
	return n.ID
}

// assembleCodeDisplayProjection 是纯函数（无 Neo4j 依赖，可单测）：算 displayDegree、分层采样、
// 诱导关系边、聚合 internal package 依赖、产出全部诊断。
func assembleCodeDisplayProjection(raw rawCodeProjection, budget CodeDisplayBudget) *CodeDisplayProjection {
	budget = budget.normalized()

	// 成员映射：symbol -> file（按 file 路径属性）-> package（按 file→package CONTAINS）。
	symbolFile := make(map[string]string, len(raw.symbols))
	symbolPackage := make(map[string]string, len(raw.symbols))
	anchored := make(map[string]struct{}, len(raw.symbols))
	for i := range raw.symbols {
		s := &raw.symbols[i]
		anchored[s.id] = struct{}{}
		if fileID := raw.fileByPath[s.file]; fileID != "" {
			symbolFile[s.id] = fileID
			if pkgID := raw.filePackage[fileID]; pkgID != "" {
				symbolPackage[s.id] = pkgID
			}
		}
	}

	// 仅保留两端都在 anchored 符号集的关系边（排除指向 BasicBlock/外部等非符号端点）。
	anchoredRels := make([]RelEdge, 0, len(raw.relations))
	displayDegree := make(map[string]int, len(raw.symbols))
	edgeAvailable := map[string]int{}
	for _, e := range raw.relations {
		if _, ok := anchored[e.SrcID]; !ok {
			continue
		}
		if _, ok := anchored[e.DstID]; !ok {
			continue
		}
		anchoredRels = append(anchoredRels, e)
		displayDegree[e.SrcID]++
		displayDegree[e.DstID]++
		edgeAvailable[strings.ToUpper(e.RelType)]++
	}

	// 分层采样。
	totalSymbols := len(raw.symbols)
	selected := make(map[string]struct{}, totalSymbols)
	selectionReason := make(map[string]string, totalSymbols)
	truncated := totalSymbols > budget.MaxSymbolsTotal

	if !truncated {
		for i := range raw.symbols {
			id := raw.symbols[i].id
			selected[id] = struct{}{}
			selectionReason[id] = codeSelectionAll
		}
	} else {
		groups := map[string][]projectedSymbol{}
		groupOrder := make([]string, 0)
		for i := range raw.symbols {
			// 分桶键语言无关：有真实包用包；无真实包但已 anchor 到 file 的（rust/cpp/c/python：
			// 无 Package-CONTAINS-File）按文件目录分桶，避免整门语言塌进单一 "" 桶被 128 截断；
			// 仍未 anchor 的（java：无 File 节点）留 "" 桶，被 128 截断（诚实、无膨胀）。
			key := codeSamplingGroupKey(symbolPackage, symbolFile, raw.symbols[i])
			if _, ok := groups[key]; !ok {
				groupOrder = append(groupOrder, key)
			}
			groups[key] = append(groups[key], raw.symbols[i])
		}
		sort.Strings(groupOrder)
		for _, pkg := range groupOrder {
			members := groups[pkg]
			sortProjectedSymbols(members, displayDegree)
			if len(members) <= budget.MaxSymbolsPerPackage {
				for i := range members {
					id := members[i].id
					selected[id] = struct{}{}
					selectionReason[id] = codeSelectionAll
				}
				continue
			}
			kept := members[:budget.MaxSymbolsPerPackage]
			nonExportedRank := 0
			for i := range kept {
				s := &kept[i]
				selected[s.id] = struct{}{}
				switch {
				case s.exported:
					selectionReason[s.id] = codeSelectionEntrypoint
				case nonExportedRank < budget.MinSymbolsPerPackage:
					selectionReason[s.id] = codeSelectionPackageMin
					nonExportedRank++
				default:
					selectionReason[s.id] = codeSelectionTopDegree
					nonExportedRank++
				}
			}
		}
	}

	// 诱导返回的关系边（两端都在 selected）+ 算 returned 计数。
	relationsReturned := make([]RelEdge, 0, len(anchoredRels))
	edgeReturned := map[string]int{}
	for _, e := range anchoredRels {
		if _, ok := selected[e.SrcID]; !ok {
			continue
		}
		if _, ok := selected[e.DstID]; !ok {
			continue
		}
		relationsReturned = append(relationsReturned, e)
		edgeReturned[strings.ToUpper(e.RelType)]++
	}
	sortRelEdges(relationsReturned)

	// 聚合 internal→internal package 依赖（端点原始 id）。
	depCounts := map[string]int{}
	depKeys := make([]string, 0)
	for _, imp := range raw.imports {
		if !raw.internalPkgIDs[imp.dst] {
			continue // 外部目标：丢出依赖边，但已计入 ImportAvailable
		}
		key := imp.src + "\x00" + imp.dst
		if _, ok := depCounts[key]; !ok {
			depKeys = append(depKeys, key)
		}
		depCounts[key]++
	}
	sort.Strings(depKeys)
	packageImports := make([]PackageDependency, 0, len(depKeys))
	for _, key := range depKeys {
		parts := strings.SplitN(key, "\x00", 2)
		packageImports = append(packageImports, PackageDependency{
			SourceID: parts[0],
			TargetID: parts[1],
			Count:    depCounts[key],
		})
	}

	// 组装节点：全部 package + file + 采样后保留的符号。
	nodes := make([]Node, 0, len(raw.packages)+len(raw.files)+len(selected))
	nodes = append(nodes, raw.packages...)
	nodes = append(nodes, raw.files...)
	for i := range raw.symbols {
		if _, ok := selected[raw.symbols[i].id]; ok {
			nodes = append(nodes, raw.symbols[i].node)
		}
	}

	// 诊断 totals 必须枚举所有 reader 放行的边类型，否则"图里有边但 totals 不计" = 诊断不诚实。
	// 与 ReadProjectRelEdges 白名单保持一致（task 202606202145 补回 EXTENDS/OVERRIDES）。
	edgeTotals := map[string]CodeProjectionCount{}
	for _, relType := range []string{"CALLS", "RETURNS", "IMPLEMENTS", "EMBEDS", "EXTENDS", "OVERRIDES"} {
		edgeTotals[relType] = CodeProjectionCount{Available: edgeAvailable[relType], Returned: edgeReturned[relType]}
	}

	return &CodeDisplayProjection{
		Nodes:           nodes,
		RelationEdges:   relationsReturned,
		PackageImports:  packageImports,
		SymbolPackage:   symbolPackage,
		SymbolFile:      symbolFile,
		FilePackage:     raw.filePackage,
		DisplayDegree:   displayDegree,
		SelectionReason: selectionReason,
		Budget:          budget,
		Truncated:       truncated,
		RoleTotals: map[string]CodeProjectionCount{
			"package": {Available: len(raw.packages), Returned: len(raw.packages)},
			"file":    {Available: len(raw.files), Returned: len(raw.files)},
			"symbol":  {Available: totalSymbols, Returned: len(selected)},
		},
		EdgeTotals:      edgeTotals,
		ImportAvailable: len(raw.imports),
	}
}

// codeSamplingGroupKey 给截断采样选分桶键，语言无关、对标地图 ground-truth（map_geojson.go:255
// `pkg := PackageID; if pkg==""{ pkg = path.Dir(FileID) }`）：
//  1. 有真实包归属（Go/TS：file->CONTAINS->package）→ 用 raw packageID，与现状一致；
//  2. 无真实包但已 anchor 到 file（rust/cpp/c/python：无 Package-CONTAINS-File）→ 按符号文件的目录
//     分桶，使每包预算（MaxSymbolsPerPackage）按目录铺开，而非整门语言塌进一个 "" 桶被截断成 128；
//  3. 仍未 anchor（java：无 File 节点，symbolFile 为空）→ 留 "" 桶（被 128 截断，诚实、不膨胀）。
//
// 此键仅用于采样分桶（确定性即可），无需等于 builder 的展示组；joern 路径无 /source/ 前缀，
// path.Dir 的目录划分与 builder 的归一化目录划分一致。
func codeSamplingGroupKey(symbolPackage, symbolFile map[string]string, sym projectedSymbol) string {
	if pkg := symbolPackage[sym.id]; pkg != "" {
		return pkg
	}
	if symbolFile[sym.id] != "" {
		if dir := path.Dir(sym.file); dir != "" && dir != "." {
			return dir
		}
	}
	return ""
}

// sortProjectedSymbols 按 03-design 排序：exported boost 在前（可靠字段才生效，非 Go 恒 false），
// 再 displayDegree desc, loc desc, start_line asc, qualified_name/name/id asc。确定性。
func sortProjectedSymbols(syms []projectedSymbol, displayDegree map[string]int) {
	sort.SliceStable(syms, func(i, j int) bool {
		a, b := syms[i], syms[j]
		if a.exported != b.exported {
			return a.exported // exported 在前
		}
		if da, db := displayDegree[a.id], displayDegree[b.id]; da != db {
			return da > db
		}
		if a.loc != b.loc {
			return a.loc > b.loc
		}
		if a.startLine != b.startLine {
			return a.startLine < b.startLine
		}
		if a.name != b.name {
			return a.name < b.name
		}
		return a.id < b.id
	})
}

func sortRelEdges(edges []RelEdge) {
	sort.SliceStable(edges, func(i, j int) bool {
		if edges[i].RelType != edges[j].RelType {
			return edges[i].RelType < edges[j].RelType
		}
		if edges[i].SrcID != edges[j].SrcID {
			return edges[i].SrcID < edges[j].SrcID
		}
		return edges[i].DstID < edges[j].DstID
	})
}

func codeStringProp(props map[string]any, keys ...string) string {
	for _, key := range keys {
		if v, ok := props[key]; ok {
			s := strings.TrimSpace(fmt.Sprintf("%v", v))
			if s != "" && s != "<nil>" {
				return s
			}
		}
	}
	return ""
}

func codeIntProp(props map[string]any, keys ...string) int {
	for _, key := range keys {
		v, ok := props[key]
		if !ok {
			continue
		}
		switch typed := v.(type) {
		case int:
			return typed
		case int64:
			return int(typed)
		case int32:
			return int(typed)
		case float64:
			return int(typed)
		case float32:
			return int(typed)
		case string:
			if n, err := strconv.Atoi(strings.TrimSpace(typed)); err == nil {
				return n
			}
		}
	}
	return 0
}

func codeBoolProp(props map[string]any, key string) bool {
	v, ok := props[key]
	if !ok {
		return false
	}
	switch typed := v.(type) {
	case bool:
		return typed
	case string:
		b, _ := strconv.ParseBool(strings.TrimSpace(typed))
		return b
	default:
		return false
	}
}
