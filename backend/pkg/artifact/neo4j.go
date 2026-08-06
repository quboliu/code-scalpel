package artifact

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"

	neo4jgraph "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

type embeddingGraphStore interface {
	EnsureVectorIndex(ctx context.Context, dimensions int) error
	WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error
	ExecuteRead(ctx context.Context, work func(tx neo4jdriver.ManagedTransaction) (any, error)) (any, error)
}

type projectStructureStore interface {
	ListPackages(ctx context.Context, projectID, filter string) ([]neo4jgraph.PackageSummary, error)
	GetProjectInsights(ctx context.Context, projectID string, limit int) (*neo4jgraph.GraphInsights, error)
	GetPackageGraph(ctx context.Context, projectID string) (*neo4jgraph.PackageGraphData, error)
	GetCouplingReport(ctx context.Context, projectID string) ([]neo4jgraph.CouplingInfo, error)
	GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]neo4jgraph.HotspotEntry, error)
	GetKeyFlows(ctx context.Context, projectID string, numFlows, maxDepth, maxEdges int) ([]neo4jgraph.KeyFlowData, error)
	GetTypeRelations(ctx context.Context, projectID string, maxTypes, maxMethods int) (neo4jgraph.TypeRelations, error)
	GetInterfaceSurface(ctx context.Context, projectID string, maxIfaces, maxFuncs int) (neo4jgraph.InterfaceSurface, error)
}

type Neo4jEmbeddingGraph struct {
	client embeddingGraphStore
}

func NewNeo4jEmbeddingGraph(client embeddingGraphStore) *Neo4jEmbeddingGraph {
	if client == nil {
		return nil
	}
	return &Neo4jEmbeddingGraph{client: client}
}

type Neo4jProjectStructureLoader struct {
	client projectStructureStore
	limit  int
}

func NewNeo4jProjectStructureLoader(client projectStructureStore) *Neo4jProjectStructureLoader {
	if client == nil {
		return nil
	}
	return &Neo4jProjectStructureLoader{client: client, limit: 80}
}

func (l *Neo4jProjectStructureLoader) LoadProjectStructure(ctx context.Context, projectID uuid.UUID) (ProjectStructure, error) {
	if l == nil || l.client == nil {
		return ProjectStructure{}, fmt.Errorf("neo4j client is not configured")
	}
	limit := l.limit
	if limit <= 0 {
		limit = 80
	}
	packages, err := l.client.ListPackages(ctx, projectID.String(), "")
	if err != nil {
		return ProjectStructure{}, err
	}
	seen := make(map[string]bool, len(packages))
	paths := make([]ProjectStructurePath, 0, min(limit, len(packages)))
	truncated := false
	for _, pkg := range packages {
		pkgPath := normalizeGraphPackagePath(pkg.Path)
		if pkgPath == "" || seen[pkgPath] {
			continue
		}
		seen[pkgPath] = true
		if len(paths) >= limit {
			truncated = true
			break
		}
		paths = append(paths, ProjectStructurePath{Path: pkgPath, Kind: "package"})
	}
	return ProjectStructure{Paths: paths, Truncated: truncated}, nil
}

func (l *Neo4jProjectStructureLoader) LoadProjectEvidence(ctx context.Context, projectID uuid.UUID) (ProjectEvidence, error) {
	if l == nil || l.client == nil {
		return ProjectEvidence{}, fmt.Errorf("neo4j client is not configured")
	}
	limit := l.limit
	if limit <= 0 {
		limit = 80
	}
	projectIDString := projectID.String()
	packages, err := l.client.ListPackages(ctx, projectIDString, "")
	if err != nil {
		return ProjectEvidence{}, fmt.Errorf("list packages: %w", err)
	}

	evidence := ProjectEvidence{
		Packages:  make([]PackageEvidence, 0, min(limit, len(packages))),
		Truncated: len(packages) > limit,
	}
	for i, pkg := range packages {
		if i >= limit {
			break
		}
		pkgPath := normalizeGraphPackagePath(pkg.Path)
		if pkgPath == "" {
			continue
		}
		evidence.Packages = append(evidence.Packages, PackageEvidence{
			Path:          pkgPath,
			Name:          strings.TrimSpace(pkg.Name),
			FileCount:     pkg.FileCount,
			TypeCount:     pkg.TypeCount,
			FunctionCount: pkg.FunctionCount,
		})
	}

	insights, err := l.client.GetProjectInsights(ctx, projectIDString, 12)
	if err != nil {
		return ProjectEvidence{}, fmt.Errorf("get project insights: %w", err)
	}
	if insights != nil {
		evidence.Summary = GraphEvidenceSummary{
			Packages:   insights.Summary.Packages,
			Functions:  insights.Summary.Functions,
			Methods:    insights.Summary.Methods,
			Calls:      insights.Summary.Calls,
			References: insights.Summary.References,
		}
		for _, item := range insights.HotPackages {
			evidence.HotPackages = append(evidence.HotPackages, HotspotEvidence{
				Name:          item.Name,
				QualifiedName: item.QualifiedName,
				File:          item.File,
				NodeType:      item.NodeType,
				IncomingCalls: item.IncomingCalls,
				OutgoingCalls: item.OutgoingCalls,
			})
		}
		for _, item := range insights.HotFunctions {
			evidence.HotFunctions = append(evidence.HotFunctions, HotspotEvidence{
				Name:          item.Name,
				QualifiedName: item.QualifiedName,
				File:          item.File,
				NodeType:      item.NodeType,
				IncomingCalls: item.IncomingCalls,
				OutgoingCalls: item.OutgoingCalls,
			})
		}
		for _, item := range insights.CrossPackageCalls {
			source := normalizeGraphPackagePath(item.Source)
			target := normalizeGraphPackagePath(item.Target)
			if source == "" || target == "" {
				// 端点是不可解析的受体片段伪包（已被 normalizeGraphPackagePath 剔为空）→ 跳过。
				continue
			}
			evidence.CrossPackageCalls = append(evidence.CrossPackageCalls, PackageRelationEvidence{
				Source: source,
				Target: target,
				Count:  item.Calls,
				Kind:   "calls",
			})
		}
	}

	packageGraph, err := l.client.GetPackageGraph(ctx, projectIDString)
	if err != nil {
		return ProjectEvidence{}, fmt.Errorf("get package graph: %w", err)
	}
	if packageGraph != nil {
		names := make(map[string]string, len(packageGraph.Packages))
		for _, pkg := range packageGraph.Packages {
			name := normalizeGraphPackagePath(pkg.QualifiedName)
			if name == "" {
				name = normalizeGraphPackagePath(pkg.Name)
			}
			if name != "" {
				names[pkg.ID] = name
			}
		}
		const relationLimit = 80
		for _, edge := range packageGraph.Edges {
			source := names[edge.Source]
			target := names[edge.Target]
			if source == "" || target == "" {
				continue
			}
			if len(evidence.PackageRelations) >= relationLimit {
				evidence.Truncated = true
				break
			}
			evidence.PackageRelations = append(evidence.PackageRelations, PackageRelationEvidence{
				Source: source,
				Target: target,
				Count:  edge.CallCount,
				Kind:   "calls",
			})
		}
	}

	// 模块耦合证据（还原旧 Profile Card 的 get_coupling_report）。
	couplings, err := l.client.GetCouplingReport(ctx, projectIDString)
	if err != nil {
		return ProjectEvidence{}, fmt.Errorf("get coupling report: %w", err)
	}
	const couplingLimit = 40
	for _, ci := range couplings {
		pkg := normalizeGraphPackagePath(ci.PackagePath)
		if pkg == "" {
			continue
		}
		if len(evidence.Coupling) >= couplingLimit {
			evidence.Truncated = true
			break
		}
		evidence.Coupling = append(evidence.Coupling, CouplingEvidence{
			Package:     pkg,
			Afferent:    ci.AfferentCoupling,
			Efferent:    ci.EfferentCoupling,
			Instability: ci.Instability,
		})
	}

	// 复杂度证据（还原旧 Profile Card 的 get_complexity_report，min_complexity=8）。
	complexities, err := l.client.GetComplexityReport(ctx, projectIDString, 8, 40)
	if err != nil {
		return ProjectEvidence{}, fmt.Errorf("get complexity report: %w", err)
	}
	for _, ce := range complexities {
		name := strings.TrimSpace(ce.Name)
		if name == "" {
			continue
		}
		evidence.Complexity = append(evidence.Complexity, ComplexityEvidence{
			Name:       name,
			File:       strings.TrimSpace(ce.File),
			StartLine:  ce.StartLine,
			Complexity: ce.Count,
		})
	}

	// 关键流程调用链（task 202606220547 切片4；202606221050 增强）：top-3 关键入口（去星形：
	// in-repo fanout 过选 + 真多层链路优先），depth 2，每流 ≤30 边，边带调用点 position。
	// fail-open：查询出错不阻断证据加载。
	if flows, err := l.client.GetKeyFlows(ctx, projectIDString, 3, 2, 30); err == nil {
		for _, f := range flows {
			fe := FlowEvidence{Root: readableCallName(f.RootQN, f.RootName)}
			for _, e := range f.Edges {
				caller := readableCallName(e.CallerQN, e.CallerName)
				callee := readableCallName(e.CalleeQN, e.CalleeName)
				if caller == "" || callee == "" {
					continue
				}
				fe.Edges = append(fe.Edges, FlowEdgeEvidence{Caller: caller, Callee: callee, Position: flowEdgeDisplayPosition(e.Position)})
			}
			if len(fe.Edges) > 0 {
				evidence.KeyFlows = append(evidence.KeyFlows, fe)
			}
		}
	}

	// 类型关系（task 202606221050 BE1）：参与 IMPLEMENTS/EMBEDS 的 in-repo 类型 + 关系边，
	// 供确定性 UML 类图。top-14 类型、每型 ≤6 方法。fail-open：出错不阻断证据加载。
	if tr, err := l.client.GetTypeRelations(ctx, projectIDString, 14, 6); err == nil {
		tre := TypeRelationsEvidence{}
		for _, n := range tr.Nodes {
			qn := strings.TrimSpace(n.QN)
			name := strings.TrimSpace(n.Name)
			if qn == "" {
				qn = name
			}
			if qn == "" {
				continue
			}
			if name == "" {
				name = readableCallName(qn, "")
			}
			tre.Types = append(tre.Types, TypeMemberEvidence{QN: qn, Name: name, Kind: n.Kind, Methods: n.Methods})
		}
		for _, e := range tr.Edges {
			// 用 QN 身份连边（消歧同名异包类型）。
			from, to := strings.TrimSpace(e.FromQN), strings.TrimSpace(e.ToQN)
			if from == "" || to == "" {
				continue
			}
			tre.Relations = append(tre.Relations, TypeRelationEdgeEvidence{From: from, To: to, Kind: e.Kind})
		}
		evidence.TypeRelations = tre
	}

	// 对外接口面（task 202606221050 BE4）：导出接口契约 + 导出入口函数（图谱真相）。
	// fail-open：出错不阻断证据加载。
	if surf, err := l.client.GetInterfaceSurface(ctx, projectIDString, 16, 16); err == nil {
		ib := InterfaceBoundaryEvidence{}
		for _, it := range surf.Interfaces {
			name := readableCallName(it.QN, it.Name)
			if name == "" {
				continue
			}
			detail := "导出接口"
			if it.Implementers > 0 {
				detail = fmt.Sprintf("%d 个实现", it.Implementers)
			}
			ib.Interfaces = append(ib.Interfaces, InterfaceSurfaceEvidence{
				Name: name, Detail: detail, File: it.File,
			})
		}
		for _, it := range surf.EntryFunctions {
			name := readableCallName(it.QN, it.Name)
			if name == "" {
				continue
			}
			ib.EntryFuncs = append(ib.EntryFuncs, InterfaceSurfaceEvidence{
				Name: name, Detail: fmt.Sprintf("扇出 %d", it.Fanout), File: it.File,
			})
		}
		evidence.InterfaceBoundary = ib
	}

	if evidence.Summary.Packages == 0 {
		evidence.Summary.Packages = len(evidence.Packages)
	}
	return evidence, nil
}

// readableCallName 把实体 qualified_name 化为可读且足以消歧的流程图节点名：
// 方法 `pkg.(Recv).Method` → `(Recv).Method`；函数 `.../pkg.Func` → `pkg.Func`；空则退回 name。
func readableCallName(qn, name string) string {
	qn = strings.TrimSpace(qn)
	if qn == "" {
		return strings.TrimSpace(name)
	}
	if i := strings.Index(qn, ".("); i >= 0 {
		return qn[i+1:]
	}
	if i := strings.LastIndex(qn, "/"); i >= 0 && i < len(qn)-1 {
		return qn[i+1:]
	}
	return qn
}

// flowEdgeDisplayPosition 把图谱里的调用点 position（file:line:col / file:line / 空）规整为
// file:line 展示形态（丢列号），供流程图做简洁可点击的 file:line 调用点注解。空安全。
func flowEdgeDisplayPosition(pos string) string {
	pos = strings.TrimSpace(pos)
	if pos == "" {
		return ""
	}
	parts := strings.Split(pos, ":")
	if len(parts) >= 3 && allDigits(parts[len(parts)-1]) && allDigits(parts[len(parts)-2]) {
		return strings.Join(parts[:len(parts)-1], ":") // file:line:col → file:line
	}
	return pos
}

func allDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func normalizeGraphPackagePath(pkgPath string) string {
	value := strings.Trim(strings.TrimSpace(pkgPath), "`\"'")
	if value == "" {
		return ""
	}
	// 丢弃受体片段伪包（如 "(AnalysisMetrics)"）：Go 无包限定方法的 qualified_name
	// 形如 "(Receiver).Method"，经上游 entityPackageExpr 字符串解析回退成 "(Receiver)"。
	// 真实包路径永不含括号——在 profile 证据层剔除，避免架构图/画像正文出现类型名伪包
	// （task 202606220308-profile-go-pkg-paren-labels；根因在 Go analyzer 方法未带包限定，另立项）。
	if strings.ContainsAny(value, "()") {
		return ""
	}
	value = strings.ReplaceAll(value, `\`, "/")
	for _, marker := range []string{"/cmd/", "/pkg/", "/internal/", "/api/", "/app/", "/src/"} {
		if idx := strings.Index(value, marker); idx >= 0 {
			return strings.Trim(value[idx+1:], "/")
		}
	}
	return strings.Trim(value, "/")
}

func (g *Neo4jEmbeddingGraph) EnsureVectorIndex(ctx context.Context, dimensions int) error {
	if g == nil || g.client == nil {
		return fmt.Errorf("neo4j client is not configured")
	}
	return g.client.EnsureVectorIndex(ctx, dimensions)
}

func (g *Neo4jEmbeddingGraph) WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error {
	if g == nil || g.client == nil {
		return fmt.Errorf("neo4j client is not configured")
	}
	return g.client.WriteEmbeddings(ctx, projectID, embeddings)
}

func (g *Neo4jEmbeddingGraph) ListEmbeddingCandidates(ctx context.Context, projectID string, afterID string, limit int) ([]EmbeddingCandidate, error) {
	if g == nil || g.client == nil {
		return nil, fmt.Errorf("neo4j client is not configured")
	}
	if limit <= 0 {
		limit = defaultLimit
	}
	result, err := g.client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId
			  AND n.embedding IS NULL
			  AND n.id > $afterId
			  AND NOT n:Deleted
			  AND any(l IN labels(n) WHERE l IN [
				'Package', 'Module', 'File',
				'Function', 'Method',
				'Class', 'Struct', 'Interface',
				'Enum', 'NamedType', 'TypeAlias'
			  ])
			RETURN n.id AS id, n.name AS name, n.qualified_name AS qname,
			       n.file AS file, n.signature AS signature,
			       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
			ORDER BY id
			LIMIT $limit
		`, map[string]any{
			"projectId": projectID,
			"afterId":   afterID,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}

		candidates := make([]EmbeddingCandidate, 0, limit)
		for cursor.Next(ctx) {
			record := cursor.Record()
			id := recordString(record, "id")
			if id == "" {
				continue
			}
			parts := []string{recordString(record, "kind") + ":"}
			if qname := recordString(record, "qname"); qname != "" {
				parts = append(parts, qname)
			} else if name := recordString(record, "name"); name != "" {
				parts = append(parts, name)
			}
			if sig := recordString(record, "signature"); sig != "" {
				parts = append(parts, "signature: "+sig)
			}
			if file := recordString(record, "file"); file != "" {
				parts = append(parts, "file: "+file)
			}
			candidates = append(candidates, EmbeddingCandidate{
				ID:   id,
				Text: strings.Join(parts, " "),
			})
		}
		return candidates, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]EmbeddingCandidate), nil
}

func recordString(record *neo4jdriver.Record, key string) string {
	value, ok := record.Get(key)
	if !ok || value == nil {
		return ""
	}
	if str, ok := value.(string); ok {
		return str
	}
	return fmt.Sprint(value)
}
