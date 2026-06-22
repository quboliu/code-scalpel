package neo4j

import (
	"context"
	"fmt"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// ──────────────────────────────────────────────
// Shared result types
// ──────────────────────────────────────────────

// EntitySummary is a lightweight representation of a code entity.
type EntitySummary struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Kind          string `json:"kind"`
	QualifiedName string `json:"qualified_name,omitempty"`
	File          string `json:"file,omitempty"`
	StartLine     int    `json:"start_line,omitempty"`
	EndLine       int    `json:"end_line,omitempty"`
	StartColumn   int    `json:"start_column,omitempty"`
	EndColumn     int    `json:"end_column,omitempty"`
	Exported      bool   `json:"exported,omitempty"`
	Signature     string `json:"signature,omitempty"`
}

// PackageSummary describes a package in the project.
type PackageSummary struct {
	Path          string `json:"path"`
	Name          string `json:"name"`
	FileCount     int    `json:"file_count"`
	TypeCount     int    `json:"type_count"`
	FunctionCount int    `json:"function_count"`
}

// CallerInfo describes a caller in a call chain.
type CallerInfo struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	Depth     int    `json:"depth"`
}

// CallPath is the result of a shortest-path query between two functions.
type CallPath struct {
	Found bool            `json:"found"`
	Path  []EntitySummary `json:"path"`
	Depth int             `json:"depth"`
}

// ImportInfo describes import relationships for a package.
type ImportRelations struct {
	Imports    []ImportEntry `json:"imports"`
	ImportedBy []ImportEntry `json:"imported_by"`
}

// ImportEntry is a single import relationship.
type ImportEntry struct {
	Path  string `json:"path"`
	Alias string `json:"alias,omitempty"`
}

// ImplementorInfo describes a type that implements an interface.
type ImplementorInfo struct {
	TypeID     string `json:"type_id"`
	TypeName   string `json:"type_name"`
	Kind       string `json:"kind"`
	ViaPointer bool   `json:"via_pointer"`
	File       string `json:"file,omitempty"`
	StartLine  int    `json:"start_line,omitempty"`
}

// InterfaceInfo describes an interface implemented by a type.
type InterfaceInfo struct {
	InterfaceID   string `json:"interface_id"`
	InterfaceName string `json:"interface_name"`
	MethodCount   int    `json:"method_count,omitempty"`
	File          string `json:"file,omitempty"`
}

// FieldAccessInfo describes all read/write access to a field or variable.
type FieldAccessInfo struct {
	Readers []EntitySummary `json:"readers"`
	Writers []EntitySummary `json:"writers"`
}

// WriteConflict describes a field/variable written by multiple functions.
type WriteConflict struct {
	FieldID   string   `json:"field_id"`
	FieldName string   `json:"field_name"`
	Writers   []string `json:"writers"`
}

// CouplingInfo describes the coupling metrics for a package.
type CouplingInfo struct {
	PackagePath      string  `json:"package_path"`
	AfferentCoupling int     `json:"afferent_coupling"`
	EfferentCoupling int     `json:"efferent_coupling"`
	Instability      float64 `json:"instability"`
}

// ImpactReport describes the impact of modifying a code entity.
type ImpactReport struct {
	DirectCallers     []EntitySummary `json:"direct_callers"`
	TransitiveCallers []CallerInfo    `json:"transitive_callers"`
	Implementors      []EntitySummary `json:"implementors,omitempty"`
	Readers           []EntitySummary `json:"readers,omitempty"`
	Writers           []EntitySummary `json:"writers,omitempty"`
	AffectedPackages  []string        `json:"affected_packages"`
}

// EntityDetail is a comprehensive view of a single entity.
type EntityDetail struct {
	EntitySummary
	Doc        string            `json:"doc,omitempty"`
	Properties map[string]string `json:"properties,omitempty"`
	Methods    []EntitySummary   `json:"methods,omitempty"`
	Fields     []EntitySummary   `json:"fields,omitempty"`
	Implements []string          `json:"implements,omitempty"`
	Embeds     []string          `json:"embeds,omitempty"`
}

// HotspotEntry is a function ranked by call count.
type HotspotEntry struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	Count     int    `json:"count"`
}

// ──────────────────────────────────────────────
// Code Navigation
// ──────────────────────────────────────────────

// ListPackages returns all packages in the project.
func (c *Client) ListPackages(ctx context.Context, projectID, filter string) ([]PackageSummary, error) {
	filterClause := ""
	params := map[string]any{"projectId": projectID}
	if filter != "" {
		filterClause = "AND p.qualified_name CONTAINS $filter"
		params["filter"] = filter
	}

	query := fmt.Sprintf(`
		MATCH (p:Package {project_id: $projectId})
		WHERE NOT p:Deleted %s
		OPTIONAL MATCH (p)-[:CONTAINS]->(f:File) WHERE NOT f:Deleted
		OPTIONAL MATCH (p)-[:CONTAINS]->(t) WHERE NOT t:Deleted AND (t:Struct OR t:Interface OR t:NamedType OR t:TypeAlias)
		OPTIONAL MATCH (p)-[:CONTAINS]->(fn) WHERE NOT fn:Deleted AND (fn:Function OR fn:Method)
		RETURN p.qualified_name AS path, p.name AS name,
		       count(DISTINCT f) AS file_count,
		       count(DISTINCT t) AS type_count,
		       count(DISTINCT fn) AS function_count
		ORDER BY path
	`, filterClause)

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		var pkgs []PackageSummary
		for cursor.Next(ctx) {
			r := cursor.Record()
			pkgs = append(pkgs, PackageSummary{
				Path:          getRecordString(r, "path"),
				Name:          getRecordString(r, "name"),
				FileCount:     getRecordInt(r, "file_count"),
				TypeCount:     getRecordInt(r, "type_count"),
				FunctionCount: getRecordInt(r, "function_count"),
			})
		}
		return pkgs, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]PackageSummary), nil
}

// ListPackageContents returns all top-level declarations in a package.
func (c *Client) ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]EntitySummary, error) {
	labelFilter := ""
	if kind != "" {
		labelMap := map[string]string{
			"struct": "Struct", "interface": "Interface", "function": "Function",
			"method": "Method", "variable": "Variable", "constant": "Constant",
			"namedtype": "NamedType", "typealias": "TypeAlias",
		}
		if label, ok := labelMap[kind]; ok {
			labelFilter = fmt.Sprintf("AND e:%s", label)
		}
	}

	query := fmt.Sprintf(`
		MATCH (p:Package {project_id: $projectId, qualified_name: $pkgPath})-[:CONTAINS]->(e)
		WHERE NOT p:Deleted AND NOT e:Deleted %s
		RETURN e.id AS id, e.name AS name,
		       [l IN labels(e) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       e.qualified_name AS qualified_name, e.file AS file,
		       e.start_line AS start_line, e.exported AS exported,
		       e.signature AS signature
		ORDER BY kind, e.name
	`, labelFilter)

	return c.queryEntitySummaries(ctx, query, map[string]any{
		"projectId": projectID,
		"pkgPath":   packagePath,
	})
}

// GetEntityDetail returns a comprehensive view of a single entity.
func (c *Client) GetEntityDetail(ctx context.Context, projectID, entityID string) (*EntityDetail, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (e:Entity {project_id: $projectId, id: $entityId})
			WHERE NOT e:Deleted
			OPTIONAL MATCH (e)-[:DEFINES]->(m) WHERE NOT m:Deleted
			OPTIONAL MATCH (e)-[:CONTAINS]->(f:Field) WHERE NOT f:Deleted
			OPTIONAL MATCH (e)-[:IMPLEMENTS]->(iface:Interface) WHERE NOT iface:Deleted
			OPTIONAL MATCH (e)-[:EMBEDS]->(emb) WHERE NOT emb:Deleted
			RETURN e,
			       [l IN labels(e) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
			       collect(DISTINCT {id: m.id, name: m.name, signature: m.signature, file: m.file, start_line: m.start_line}) AS methods,
			       collect(DISTINCT {id: f.id, name: f.name, type: f.type, file: f.file}) AS fields,
			       collect(DISTINCT iface.qualified_name) AS implements,
			       collect(DISTINCT emb.qualified_name) AS embeds
		`, map[string]any{
			"projectId": projectID,
			"entityId":  entityID,
		})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, fmt.Errorf("entity not found: %s", entityID)
		}

		nodeVal, _ := record.Get("e")
		n, ok := nodeVal.(neo4j.Node)
		if !ok {
			return nil, fmt.Errorf("unexpected result type")
		}

		detail := &EntityDetail{
			EntitySummary: EntitySummary{
				ID:            getStringProp(n.Props, "id"),
				Name:          getStringProp(n.Props, "name"),
				Kind:          getRecordString(record, "kind"),
				QualifiedName: getStringProp(n.Props, "qualified_name"),
				File:          getStringProp(n.Props, "file"),
				StartLine:     getIntProp(n.Props, "start_line"),
				EndLine:       getIntProp(n.Props, "end_line"),
				StartColumn:   getIntProp(n.Props, "start_column"),
				EndColumn:     getIntProp(n.Props, "end_column"),
				Exported:      getStringProp(n.Props, "exported") == "true",
				Signature:     getStringProp(n.Props, "signature"),
			},
			Doc:        getStringProp(n.Props, "doc"),
			Properties: make(map[string]string),
		}

		// Copy all string properties
		for k, v := range n.Props {
			if s, ok := v.(string); ok {
				detail.Properties[k] = s
			}
		}

		// Methods
		if methods, ok := record.Get("methods"); ok {
			if methodList, ok := methods.([]any); ok {
				for _, m := range methodList {
					if mm, ok := m.(map[string]any); ok {
						if mm["id"] == nil {
							continue
						}
						detail.Methods = append(detail.Methods, entitySummaryFromMap(mm))
					}
				}
			}
		}

		// Fields
		if fields, ok := record.Get("fields"); ok {
			if fieldList, ok := fields.([]any); ok {
				for _, f := range fieldList {
					if fm, ok := f.(map[string]any); ok {
						if fm["id"] == nil {
							continue
						}
						detail.Fields = append(detail.Fields, entitySummaryFromMap(fm))
					}
				}
			}
		}

		// Implements
		if impls, ok := record.Get("implements"); ok {
			if implList, ok := impls.([]any); ok {
				for _, i := range implList {
					if s, ok := i.(string); ok && s != "" {
						detail.Implements = append(detail.Implements, s)
					}
				}
			}
		}

		// Embeds
		if embs, ok := record.Get("embeds"); ok {
			if embList, ok := embs.([]any); ok {
				for _, e := range embList {
					if s, ok := e.(string); ok && s != "" {
						detail.Embeds = append(detail.Embeds, s)
					}
				}
			}
		}

		return detail, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*EntityDetail), nil
}

// GetFileDeclarations returns all declarations in a specific file.
func (c *Client) GetFileDeclarations(ctx context.Context, projectID, filePath string) ([]EntitySummary, error) {
	return c.queryEntitySummaries(ctx, `
		MATCH (f:File {project_id: $projectId})-[:DECLARES]->(e)
		WHERE NOT f:Deleted AND NOT e:Deleted
		  AND f.file ENDS WITH $filePath
		RETURN e.id AS id, e.name AS name,
		       [l IN labels(e) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       e.qualified_name AS qualified_name, e.file AS file,
		       e.start_line AS start_line, e.end_line AS end_line,
		       e.start_column AS start_column, e.end_column AS end_column,
		       e.exported AS exported, e.signature AS signature
		ORDER BY e.start_line
	`, map[string]any{
		"projectId": projectID,
		"filePath":  filePath,
	})
}

// ──────────────────────────────────────────────
// Dependency Analysis
// ──────────────────────────────────────────────

// GetPackageImports returns import and imported-by relationships for a package.
func (c *Client) GetPackageImports(ctx context.Context, projectID, pkgPath, direction string) (*ImportRelations, error) {
	rel := &ImportRelations{}

	if direction == "" || direction == "both" || direction == "outgoing" {
		imports, err := c.queryImports(ctx, `
			MATCH (p:Package {project_id: $projectId, qualified_name: $pkgPath})-[r:IMPORTS]->(dep:Package)
			WHERE NOT p:Deleted AND NOT dep:Deleted
			RETURN dep.qualified_name AS path, r.alias AS alias
			ORDER BY path
		`, projectID, pkgPath)
		if err != nil {
			return nil, err
		}
		rel.Imports = imports
	}

	if direction == "" || direction == "both" || direction == "incoming" {
		importedBy, err := c.queryImports(ctx, `
			MATCH (dep:Package)-[:IMPORTS]->(p:Package {project_id: $projectId, qualified_name: $pkgPath})
			WHERE NOT dep:Deleted AND NOT p:Deleted
			RETURN dep.qualified_name AS path, '' AS alias
			ORDER BY path
		`, projectID, pkgPath)
		if err != nil {
			return nil, err
		}
		rel.ImportedBy = importedBy
	}

	return rel, nil
}

// GetTransitiveDeps returns all transitive dependencies of a package.
func (c *Client) GetTransitiveDeps(ctx context.Context, projectID, pkgPath string, maxDepth int) ([]CallerInfo, error) {
	if maxDepth <= 0 {
		maxDepth = 10
	}
	query := fmt.Sprintf(`
		MATCH path = (p:Package {project_id: $projectId, qualified_name: $pkgPath})-[:IMPORTS*1..%d]->(dep:Package)
		WHERE NOT p:Deleted AND NOT dep:Deleted
		WITH dep, min(length(path)) AS depth
		RETURN dep.id AS id, dep.qualified_name AS name, '' AS kind, '' AS file, 0 AS start_line, depth
		ORDER BY depth, name
	`, maxDepth)

	return c.queryCallerInfos(ctx, query, map[string]any{
		"projectId": projectID,
		"pkgPath":   pkgPath,
	})
}

// DetectCircularDeps finds circular dependency chains among packages.
func (c *Client) DetectCircularDeps(ctx context.Context, projectID string) ([][]string, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH cycle = (p:Package {project_id: $projectId})-[:IMPORTS*2..6]->(p)
			WHERE NOT p:Deleted
			WITH [n IN nodes(cycle) | n.qualified_name] AS chain
			RETURN DISTINCT chain
			LIMIT 50
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		var cycles [][]string
		for cursor.Next(ctx) {
			r := cursor.Record()
			chainVal, _ := r.Get("chain")
			if chain, ok := chainVal.([]any); ok {
				var c []string
				for _, v := range chain {
					if s, ok := v.(string); ok {
						c = append(c, s)
					}
				}
				cycles = append(cycles, c)
			}
		}
		return cycles, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([][]string), nil
}

// ──────────────────────────────────────────────
// Call Chain Analysis
// ──────────────────────────────────────────────

// GetCallers returns functions that call the given function (upstream).
func (c *Client) GetCallers(ctx context.Context, projectID, functionID string, maxDepth int) ([]CallerInfo, error) {
	if maxDepth <= 0 {
		maxDepth = 3
	}
	query := fmt.Sprintf(`
		MATCH path = (caller)-[:CALLS*1..%d]->(f:Entity {project_id: $projectId, id: $funcId})
		WHERE NOT caller:Deleted AND NOT f:Deleted
		WITH caller, min(length(path)) AS depth,
		     [l IN labels(caller) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
		RETURN caller.id AS id, caller.name AS name, kind, caller.file AS file,
		       caller.start_line AS start_line, depth
		ORDER BY depth, name
	`, maxDepth)

	return c.queryCallerInfos(ctx, query, map[string]any{
		"projectId": projectID,
		"funcId":    functionID,
	})
}

// GetCallees returns functions called by the given function (downstream).
func (c *Client) GetCallees(ctx context.Context, projectID, functionID string, maxDepth int) ([]CallerInfo, error) {
	if maxDepth <= 0 {
		maxDepth = 3
	}
	query := fmt.Sprintf(`
		MATCH path = (f:Entity {project_id: $projectId, id: $funcId})-[:CALLS*1..%d]->(callee)
		WHERE NOT f:Deleted AND NOT callee:Deleted
		WITH callee, min(length(path)) AS depth,
		     [l IN labels(callee) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
		RETURN callee.id AS id, callee.name AS name, kind, callee.file AS file,
		       callee.start_line AS start_line, depth
		ORDER BY depth, name
	`, maxDepth)

	return c.queryCallerInfos(ctx, query, map[string]any{
		"projectId": projectID,
		"funcId":    functionID,
	})
}

// FlowEdgeData 是关键流程调用链中的一条相邻调用边（caller -> callee）。
type FlowEdgeData struct {
	CallerName, CallerQN, CalleeName, CalleeQN string
}

// KeyFlowData 是一条关键流程：以高扇出函数为 root 的调用链边集。
type KeyFlowData struct {
	RootName, RootQN string
	Edges            []FlowEdgeData
}

// GetKeyFlows 选出度（fan-out）最高的 top-numFlows 函数作为入口，返回各自的调用链**边**
// （unwind 路径取相邻边、去重、有界）。供 profile 确定性渲染关键流程图（task 202606220547，
// 切片4）。只读、有界（depth/edges 上限防爆）。
func (c *Client) GetKeyFlows(ctx context.Context, projectID string, numFlows, maxDepth, maxEdges int) ([]KeyFlowData, error) {
	if numFlows <= 0 {
		numFlows = 2
	}
	if maxDepth <= 0 {
		maxDepth = 2
	}
	if maxEdges <= 0 {
		maxEdges = 30
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		rootCursor, err := tx.Run(ctx, `
			MATCH (r:Entity {project_id: $projectId})
			WHERE (r:Function OR r:Method) AND NOT r:Deleted AND coalesce(r.name, '') <> ''
			WITH r, COUNT { (r)-[:CALLS]->() } AS fanout
			WHERE fanout >= 3
			RETURN r.id AS id, r.name AS name, coalesce(r.qualified_name, r.name) AS qn
			ORDER BY fanout DESC, name ASC
			LIMIT $numFlows
		`, map[string]any{"projectId": projectID, "numFlows": numFlows})
		if err != nil {
			return nil, err
		}
		type rootRec struct{ id, name, qn string }
		var roots []rootRec
		for rootCursor.Next(ctx) {
			rec := rootCursor.Record()
			roots = append(roots, rootRec{id: asString(rec, "id"), name: asString(rec, "name"), qn: asString(rec, "qn")})
		}
		if err := rootCursor.Err(); err != nil {
			return nil, err
		}

		// 按调用深度（root 近端优先）+ 名称确定性排序后再 LIMIT，保证产物可复现。
		edgesQuery := fmt.Sprintf(`
			MATCH p = (root:Entity {project_id: $projectId, id: $rootId})-[:CALLS*1..%d]->(c)
			WHERE NOT root:Deleted AND NOT c:Deleted
			UNWIND range(0, length(p)-1) AS i
			WITH i, nodes(p)[i] AS s, nodes(p)[i+1] AS d
			WHERE NOT s:Deleted AND NOT d:Deleted
			  AND coalesce(s.name, '') <> '' AND coalesce(d.name, '') <> ''
			  AND coalesce(s.file, '') <> '' AND coalesce(d.file, '') <> ''
			WITH s.name AS cn, coalesce(s.qualified_name, s.name) AS cqn, d.name AS dn, coalesce(d.qualified_name, d.name) AS dqn, min(i) AS depth
			RETURN cn, cqn, dn, dqn
			ORDER BY depth ASC, cn ASC, dn ASC
			LIMIT $maxEdges
		`, maxDepth)
		flows := make([]KeyFlowData, 0, len(roots))
		for _, rt := range roots {
			ec, err := tx.Run(ctx, edgesQuery, map[string]any{"projectId": projectID, "rootId": rt.id, "maxEdges": maxEdges})
			if err != nil {
				return nil, err
			}
			flow := KeyFlowData{RootName: rt.name, RootQN: rt.qn}
			for ec.Next(ctx) {
				r := ec.Record()
				flow.Edges = append(flow.Edges, FlowEdgeData{
					CallerName: asString(r, "cn"), CallerQN: asString(r, "cqn"),
					CalleeName: asString(r, "dn"), CalleeQN: asString(r, "dqn"),
				})
			}
			if err := ec.Err(); err != nil {
				return nil, err
			}
			if len(flow.Edges) > 0 {
				flows = append(flows, flow)
			}
		}
		return flows, nil
	})
	if err != nil {
		return nil, err
	}
	return result.([]KeyFlowData), nil
}

// GetCallPath finds the shortest call path between two functions.
func (c *Client) GetCallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*CallPath, error) {
	if maxDepth <= 0 {
		maxDepth = 15
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, fmt.Sprintf(`
			MATCH path = shortestPath(
				(a:Entity {project_id: $projectId, id: $fromId})-[:CALLS*..%d]->(b:Entity {project_id: $projectId, id: $toId})
			)
			WHERE NOT a:Deleted AND NOT b:Deleted
			RETURN [n IN nodes(path) | {id: n.id, name: n.name, file: n.file}] AS chain
		`, maxDepth), map[string]any{
			"projectId": projectID,
			"fromId":    fromID,
			"toId":      toID,
		})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return &CallPath{Found: false}, nil
		}
		chainVal, _ := record.Get("chain")
		chain, ok := chainVal.([]any)
		if !ok || len(chain) == 0 {
			return &CallPath{Found: false}, nil
		}
		cp := &CallPath{Found: true, Depth: len(chain) - 1}
		for _, item := range chain {
			if m, ok := item.(map[string]any); ok {
				cp.Path = append(cp.Path, entitySummaryFromMap(m))
			}
		}
		return cp, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*CallPath), nil
}

// GetCallHotspots returns the most-called functions.
func (c *Client) GetCallHotspots(ctx context.Context, projectID string, limit int) ([]HotspotEntry, error) {
	if limit <= 0 {
		limit = 20
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (caller)-[:CALLS]->(f:Entity {project_id: $projectId})
			WHERE NOT f:Deleted AND NOT caller:Deleted
			WITH f, count(DISTINCT caller) AS cnt
			RETURN f.id AS id, f.name AS name, f.file AS file,
			       f.start_line AS start_line, cnt AS count
			ORDER BY cnt DESC
			LIMIT $limit
		`, map[string]any{
			"projectId": projectID,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}
		var entries []HotspotEntry
		for cursor.Next(ctx) {
			r := cursor.Record()
			entries = append(entries, HotspotEntry{
				ID:        getRecordString(r, "id"),
				Name:      getRecordString(r, "name"),
				File:      getRecordString(r, "file"),
				StartLine: getRecordInt(r, "start_line"),
				Count:     getRecordInt(r, "count"),
			})
		}
		return entries, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]HotspotEntry), nil
}

// ──────────────────────────────────────────────
// Impact Analysis
// ──────────────────────────────────────────────

// AnalyzeImpact evaluates the impact of modifying a code entity.
func (c *Client) AnalyzeImpact(ctx context.Context, projectID, entityID string, maxDepth int) (*ImpactReport, error) {
	if maxDepth <= 0 {
		maxDepth = 3
	}
	report := &ImpactReport{}

	// Direct callers
	directCallers, err := c.queryEntitySummaries(ctx, `
		MATCH (caller)-[:CALLS]->(e:Entity {project_id: $projectId, id: $entityId})
		WHERE NOT caller:Deleted AND NOT e:Deleted
		RETURN caller.id AS id, caller.name AS name,
		       [l IN labels(caller) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       caller.qualified_name AS qualified_name, caller.file AS file,
		       caller.start_line AS start_line, '' AS exported, caller.signature AS signature
		ORDER BY name
	`, map[string]any{"projectId": projectID, "entityId": entityID})
	if err != nil {
		return nil, err
	}
	report.DirectCallers = directCallers

	// Transitive callers (depth > 1)
	if maxDepth > 1 {
		transitive, err := c.GetCallers(ctx, projectID, entityID, maxDepth)
		if err != nil {
			return nil, err
		}
		for _, t := range transitive {
			if t.Depth > 1 {
				report.TransitiveCallers = append(report.TransitiveCallers, t)
			}
		}
	}

	// Implementors (if entity is an interface)
	implementors, _ := c.queryEntitySummaries(ctx, `
		MATCH (impl)-[:IMPLEMENTS]->(e:Entity {project_id: $projectId, id: $entityId})
		WHERE NOT impl:Deleted AND NOT e:Deleted
		RETURN impl.id AS id, impl.name AS name,
		       [l IN labels(impl) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       impl.qualified_name AS qualified_name, impl.file AS file,
		       impl.start_line AS start_line, '' AS exported, '' AS signature
	`, map[string]any{"projectId": projectID, "entityId": entityID})
	report.Implementors = implementors

	// Readers and writers (if entity is a field/variable)
	readers, _ := c.queryEntitySummaries(ctx, `
		MATCH (fn)-[:READS]->(e:Entity {project_id: $projectId, id: $entityId})
		WHERE NOT fn:Deleted AND NOT e:Deleted
		RETURN fn.id AS id, fn.name AS name,
		       [l IN labels(fn) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       fn.qualified_name AS qualified_name, fn.file AS file,
		       fn.start_line AS start_line, '' AS exported, '' AS signature
	`, map[string]any{"projectId": projectID, "entityId": entityID})
	report.Readers = readers

	writers, _ := c.queryEntitySummaries(ctx, `
		MATCH (fn)-[:WRITES]->(e:Entity {project_id: $projectId, id: $entityId})
		WHERE NOT fn:Deleted AND NOT e:Deleted
		RETURN fn.id AS id, fn.name AS name,
		       [l IN labels(fn) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       fn.qualified_name AS qualified_name, fn.file AS file,
		       fn.start_line AS start_line, '' AS exported, '' AS signature
	`, map[string]any{"projectId": projectID, "entityId": entityID})
	report.Writers = writers

	// Affected packages
	pkgSet := make(map[string]bool)
	for i := range report.DirectCallers {
		c := report.DirectCallers[i]
		if c.File != "" {
			pkgSet[c.File] = true
		}
	}
	for _, t := range report.TransitiveCallers {
		if t.File != "" {
			pkgSet[t.File] = true
		}
	}
	for pkg := range pkgSet {
		report.AffectedPackages = append(report.AffectedPackages, pkg)
	}

	return report, nil
}

// ──────────────────────────────────────────────
// Interface & Type Analysis
// ──────────────────────────────────────────────

// GetImplementations returns all types that implement the given interface.
func (c *Client) GetImplementations(ctx context.Context, projectID, interfaceID string) ([]ImplementorInfo, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (t)-[r:IMPLEMENTS]->(i:Entity {project_id: $projectId, id: $ifaceId})
			WHERE NOT t:Deleted AND NOT i:Deleted
			RETURN t.id AS type_id, t.name AS type_name,
			       [l IN labels(t) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
			       r.via_pointer AS via_pointer, t.file AS file, t.start_line AS start_line
			ORDER BY type_name
		`, map[string]any{
			"projectId": projectID,
			"ifaceId":   interfaceID,
		})
		if err != nil {
			return nil, err
		}
		var infos []ImplementorInfo
		for cursor.Next(ctx) {
			r := cursor.Record()
			infos = append(infos, ImplementorInfo{
				TypeID:     getRecordString(r, "type_id"),
				TypeName:   getRecordString(r, "type_name"),
				Kind:       getRecordString(r, "kind"),
				ViaPointer: getRecordString(r, "via_pointer") == "true",
				File:       getRecordString(r, "file"),
				StartLine:  getRecordInt(r, "start_line"),
			})
		}
		return infos, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]ImplementorInfo), nil
}

// GetInterfacesOf returns all interfaces implemented by the given type.
func (c *Client) GetInterfacesOf(ctx context.Context, projectID, typeID string) ([]InterfaceInfo, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (t:Entity {project_id: $projectId, id: $typeId})-[:IMPLEMENTS]->(i:Interface)
			WHERE NOT t:Deleted AND NOT i:Deleted
			RETURN i.id AS interface_id, i.name AS interface_name,
			       i.method_count AS method_count, i.file AS file
			ORDER BY interface_name
		`, map[string]any{
			"projectId": projectID,
			"typeId":    typeID,
		})
		if err != nil {
			return nil, err
		}
		var infos []InterfaceInfo
		for cursor.Next(ctx) {
			r := cursor.Record()
			infos = append(infos, InterfaceInfo{
				InterfaceID:   getRecordString(r, "interface_id"),
				InterfaceName: getRecordString(r, "interface_name"),
				MethodCount:   getRecordInt(r, "method_count"),
				File:          getRecordString(r, "file"),
			})
		}
		return infos, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]InterfaceInfo), nil
}

// ──────────────────────────────────────────────
// Data Flow Analysis
// ──────────────────────────────────────────────

// GetFieldAccess returns all functions that read or write a field/variable.
func (c *Client) GetFieldAccess(ctx context.Context, projectID, fieldID string) (*FieldAccessInfo, error) {
	info := &FieldAccessInfo{}

	readers, err := c.queryEntitySummaries(ctx, `
		MATCH (fn)-[:READS]->(f:Entity {project_id: $projectId, id: $fieldId})
		WHERE NOT fn:Deleted AND NOT f:Deleted
		RETURN fn.id AS id, fn.name AS name,
		       [l IN labels(fn) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       fn.qualified_name AS qualified_name, fn.file AS file,
		       fn.start_line AS start_line, '' AS exported, '' AS signature
		ORDER BY name
	`, map[string]any{"projectId": projectID, "fieldId": fieldID})
	if err != nil {
		return nil, err
	}
	info.Readers = readers

	writers, err := c.queryEntitySummaries(ctx, `
		MATCH (fn)-[:WRITES]->(f:Entity {project_id: $projectId, id: $fieldId})
		WHERE NOT fn:Deleted AND NOT f:Deleted
		RETURN fn.id AS id, fn.name AS name,
		       [l IN labels(fn) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       fn.qualified_name AS qualified_name, fn.file AS file,
		       fn.start_line AS start_line, '' AS exported, '' AS signature
		ORDER BY name
	`, map[string]any{"projectId": projectID, "fieldId": fieldID})
	if err != nil {
		return nil, err
	}
	info.Writers = writers

	return info, nil
}

// DetectWriteConflicts finds fields/variables written by multiple functions.
func (c *Client) DetectWriteConflicts(ctx context.Context, projectID string) ([]WriteConflict, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (fn)-[:WRITES]->(f:Entity {project_id: $projectId})
			WHERE NOT fn:Deleted AND NOT f:Deleted AND (f:Field OR f:Variable)
			WITH f, collect(DISTINCT fn.qualified_name) AS writers
			WHERE size(writers) > 1
			RETURN f.id AS field_id, f.name AS field_name, writers
			ORDER BY size(writers) DESC
			LIMIT 50
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		var conflicts []WriteConflict
		for cursor.Next(ctx) {
			r := cursor.Record()
			wc := WriteConflict{
				FieldID:   getRecordString(r, "field_id"),
				FieldName: getRecordString(r, "field_name"),
			}
			if w, ok := r.Get("writers"); ok {
				if writers, ok := w.([]any); ok {
					for _, wr := range writers {
						if s, ok := wr.(string); ok {
							wc.Writers = append(wc.Writers, s)
						}
					}
				}
			}
			conflicts = append(conflicts, wc)
		}
		return conflicts, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]WriteConflict), nil
}

// ──────────────────────────────────────────────
// Quality Analysis
// ──────────────────────────────────────────────

// GetComplexityReport returns functions ranked by cyclomatic complexity.
func (c *Client) GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]HotspotEntry, error) {
	if minComplexity <= 0 {
		minComplexity = 5
	}
	if limit <= 0 {
		limit = 50
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (fn)-[:CONTAINS]->(bb:BasicBlock {project_id: $projectId})
			WHERE NOT fn:Deleted AND bb.is_entry = 'true' AND bb.complexity IS NOT NULL
			WITH fn, toInteger(bb.complexity) AS cx
			WHERE cx >= $minCx
			RETURN fn.id AS id, fn.name AS name, fn.file AS file,
			       fn.start_line AS start_line, cx AS count
			ORDER BY cx DESC
			LIMIT $limit
		`, map[string]any{
			"projectId": projectID,
			"minCx":     minComplexity,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}
		var entries []HotspotEntry
		for cursor.Next(ctx) {
			r := cursor.Record()
			entries = append(entries, HotspotEntry{
				ID:        getRecordString(r, "id"),
				Name:      getRecordString(r, "name"),
				File:      getRecordString(r, "file"),
				StartLine: getRecordInt(r, "start_line"),
				Count:     getRecordInt(r, "count"),
			})
		}
		return entries, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]HotspotEntry), nil
}

// DetectDeadCode finds exported functions with no callers.
func (c *Client) DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]EntitySummary, error) {
	excludeClause := "AND NOT fn.name IN ['main', 'init']"
	excludeClause += " AND NOT fn.file ENDS WITH '_test.go'"
	for i := range excludePatterns {
		paramName := fmt.Sprintf("excl%d", i)
		excludeClause += fmt.Sprintf(" AND NOT fn.qualified_name CONTAINS $%s", paramName)
	}

	query := fmt.Sprintf(`
		MATCH (fn:Entity {project_id: $projectId})
		WHERE NOT fn:Deleted AND (fn:Function OR fn:Method)
		  AND fn.exported = 'true'
		  %s
		  AND NOT EXISTS { (caller)-[:CALLS]->(fn) WHERE NOT caller:Deleted }
		RETURN fn.id AS id, fn.name AS name,
		       [l IN labels(fn) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       fn.qualified_name AS qualified_name, fn.file AS file,
		       fn.start_line AS start_line, fn.exported AS exported, fn.signature AS signature
		ORDER BY file, start_line
		LIMIT 200
	`, excludeClause)

	params := map[string]any{"projectId": projectID}
	for i, p := range excludePatterns {
		params[fmt.Sprintf("excl%d", i)] = p
	}

	return c.queryEntitySummaries(ctx, query, params)
}

// GetCouplingReport returns package coupling metrics.
func (c *Client) GetCouplingReport(ctx context.Context, projectID string) ([]CouplingInfo, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (p:Package {project_id: $projectId})
			WHERE NOT p:Deleted
			OPTIONAL MATCH (p)-[:IMPORTS]->(dep:Package) WHERE NOT dep:Deleted
			OPTIONAL MATCH (dependent:Package)-[:IMPORTS]->(p) WHERE NOT dependent:Deleted
			WITH p, count(DISTINCT dep) AS ce, count(DISTINCT dependent) AS ca
			RETURN p.qualified_name AS package_path, ca AS afferent, ce AS efferent,
			       CASE WHEN ca + ce > 0 THEN toFloat(ce) / (ca + ce) ELSE 0.0 END AS instability
			ORDER BY instability DESC
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		var infos []CouplingInfo
		for cursor.Next(ctx) {
			r := cursor.Record()
			ci := CouplingInfo{
				PackagePath:      getRecordString(r, "package_path"),
				AfferentCoupling: getRecordInt(r, "afferent"),
				EfferentCoupling: getRecordInt(r, "efferent"),
			}
			if v, ok := r.Get("instability"); ok {
				if f, ok := v.(float64); ok {
					ci.Instability = f
				}
			}
			infos = append(infos, ci)
		}
		return infos, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]CouplingInfo), nil
}

// ──────────────────────────────────────────────
// Concurrency Analysis
// ──────────────────────────────────────────────

// GoroutineLaunch describes a goroutine launch point.
type GoroutineLaunch struct {
	LauncherID   string `json:"launcher_id"`
	LauncherName string `json:"launcher_name"`
	TargetID     string `json:"target_id"`
	TargetName   string `json:"target_name"`
	File         string `json:"file,omitempty"`
	StartLine    int    `json:"start_line,omitempty"`
}

// GetGoroutineLaunches returns all goroutine launch points in the project.
func (c *Client) GetGoroutineLaunches(ctx context.Context, projectID string) ([]GoroutineLaunch, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (launcher)-[:LAUNCHES]->(target)
			WHERE launcher.project_id = $projectId AND NOT launcher:Deleted AND NOT target:Deleted
			RETURN launcher.id AS launcher_id, launcher.name AS launcher_name,
			       target.id AS target_id, target.name AS target_name,
			       launcher.file AS file, launcher.start_line AS start_line
			ORDER BY file, start_line
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		var launches []GoroutineLaunch
		for cursor.Next(ctx) {
			r := cursor.Record()
			launches = append(launches, GoroutineLaunch{
				LauncherID:   getRecordString(r, "launcher_id"),
				LauncherName: getRecordString(r, "launcher_name"),
				TargetID:     getRecordString(r, "target_id"),
				TargetName:   getRecordString(r, "target_name"),
				File:         getRecordString(r, "file"),
				StartLine:    getRecordInt(r, "start_line"),
			})
		}
		return launches, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]GoroutineLaunch), nil
}

// SearchEntities searches for entities by name keyword, optionally filtered by kind.
func (c *Client) SearchEntities(ctx context.Context, projectID, keyword, kind string, limit int) ([]EntitySummary, error) {
	if limit <= 0 {
		limit = 20
	}
	kindClause := ""
	if kind != "" {
		kindClause = "AND n.kind = $kind"
	}
	query := fmt.Sprintf(`
		MATCH (n)
		WHERE n.project_id = $projectId
		  AND NOT n:Deleted
		  AND (toLower(n.name) CONTAINS toLower($keyword) OR toLower(n.qualified_name) CONTAINS toLower($keyword))
		  %s
		RETURN elementId(n) AS id, n.name AS name, n.kind AS kind,
		       n.qualified_name AS qualified_name, n.file AS file,
		       n.start_line AS start_line, n.exported AS exported,
		       n.signature AS signature
		ORDER BY n.name
		LIMIT $limit
	`, kindClause)
	params := map[string]any{
		"projectId": projectID,
		"keyword":   keyword,
		"limit":     limit,
	}
	if kind != "" {
		params["kind"] = kind
	}
	return c.queryEntitySummaries(ctx, query, params)
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

func (c *Client) queryEntitySummaries(ctx context.Context, query string, params map[string]any) ([]EntitySummary, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		var entities []EntitySummary
		for cursor.Next(ctx) {
			r := cursor.Record()
			entities = append(entities, EntitySummary{
				ID:            getRecordString(r, "id"),
				Name:          getRecordString(r, "name"),
				Kind:          getRecordString(r, "kind"),
				QualifiedName: getRecordString(r, "qualified_name"),
				File:          getRecordString(r, "file"),
				StartLine:     getRecordInt(r, "start_line"),
				EndLine:       getRecordInt(r, "end_line"),
				StartColumn:   getRecordInt(r, "start_column"),
				EndColumn:     getRecordInt(r, "end_column"),
				Exported:      getRecordString(r, "exported") == "true",
				Signature:     getRecordString(r, "signature"),
			})
		}
		return entities, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]EntitySummary), nil
}

func (c *Client) queryCallerInfos(ctx context.Context, query string, params map[string]any) ([]CallerInfo, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		var infos []CallerInfo
		for cursor.Next(ctx) {
			r := cursor.Record()
			infos = append(infos, CallerInfo{
				ID:        getRecordString(r, "id"),
				Name:      getRecordString(r, "name"),
				Kind:      getRecordString(r, "kind"),
				File:      getRecordString(r, "file"),
				StartLine: getRecordInt(r, "start_line"),
				Depth:     getRecordInt(r, "depth"),
			})
		}
		return infos, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]CallerInfo), nil
}

func (c *Client) queryImports(ctx context.Context, query, projectID, pkgPath string) ([]ImportEntry, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, map[string]any{
			"projectId": projectID,
			"pkgPath":   pkgPath,
		})
		if err != nil {
			return nil, err
		}
		var entries []ImportEntry
		for cursor.Next(ctx) {
			r := cursor.Record()
			entries = append(entries, ImportEntry{
				Path:  getRecordString(r, "path"),
				Alias: getRecordString(r, "alias"),
			})
		}
		return entries, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]ImportEntry), nil
}

func getRecordString(r *neo4j.Record, key string) string {
	v, ok := r.Get(key)
	if !ok || v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return fmt.Sprintf("%v", v)
}

func getRecordInt(r *neo4j.Record, key string) int {
	v, ok := r.Get(key)
	if !ok || v == nil {
		return 0
	}
	switch n := v.(type) {
	case int64:
		return int(n)
	case int:
		return n
	case float64:
		return int(n)
	default:
		return 0
	}
}

func entitySummaryFromMap(m map[string]any) EntitySummary {
	es := EntitySummary{}
	if v, ok := m["id"]; ok && v != nil {
		es.ID = fmt.Sprintf("%v", v)
	}
	if v, ok := m["name"]; ok && v != nil {
		es.Name = fmt.Sprintf("%v", v)
	}
	if v, ok := m["kind"]; ok && v != nil {
		es.Kind = fmt.Sprintf("%v", v)
	}
	if v, ok := m["file"]; ok && v != nil {
		es.File = fmt.Sprintf("%v", v)
	}
	if v, ok := m["signature"]; ok && v != nil {
		es.Signature = fmt.Sprintf("%v", v)
	}
	if v, ok := m["start_line"]; ok && v != nil {
		switch n := v.(type) {
		case int64:
			es.StartLine = int(n)
		case float64:
			es.StartLine = int(n)
		}
	}
	return es
}
