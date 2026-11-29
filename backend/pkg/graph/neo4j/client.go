// Package neo4j provides Neo4j graph database client.
// 跨包消费者必须走接口，composition root 与同包实现可持具体 Client。
package neo4j

import (
	"context"
	"fmt"
	"log/slog"
	"sort"
	"strings"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/vocabulary"
)

// Client wraps the Neo4j driver with application-specific methods.
type Client struct {
	driver   neo4j.DriverWithContext
	database string
}

// NewClient creates a new Neo4j client.
func NewClient(cfg config.Neo4jConfig) (*Client, error) {
	driver, err := neo4j.NewDriverWithContext(
		cfg.URI,
		neo4j.BasicAuth(cfg.Username, cfg.Password, ""),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create Neo4j driver: %w", err)
	}

	return &Client{
		driver:   driver,
		database: cfg.Database,
	}, nil
}

// Ping verifies connectivity to Neo4j.
func (c *Client) Ping(ctx context.Context) error {
	return c.driver.VerifyConnectivity(ctx)
}

// Close closes the Neo4j driver.
func (c *Client) Close(ctx context.Context) error {
	return c.driver.Close(ctx)
}

// ExecuteRead executes a read transaction.
func (c *Client) ExecuteRead(ctx context.Context, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error) {
	session := c.driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: c.database,
		AccessMode:   neo4j.AccessModeRead,
	})
	defer session.Close(ctx)

	return session.ExecuteRead(ctx, work)
}

// ExecuteWrite executes a write transaction (one-shot: creates and closes a session).
func (c *Client) ExecuteWrite(ctx context.Context, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error) {
	session := c.driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: c.database,
		AccessMode:   neo4j.AccessModeWrite,
	})
	defer session.Close(ctx)

	return session.ExecuteWrite(ctx, work)
}

// WriteSession returns a long-lived write session for batch pipelines that
// issue many sequential transactions. The caller MUST close the session.
func (c *Client) WriteSession(ctx context.Context) neo4j.SessionWithContext {
	return c.driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: c.database,
		AccessMode:   neo4j.AccessModeWrite,
	})
}

// GetProjectGraph retrieves the graph data for a project.
func (c *Client) GetProjectGraph(ctx context.Context, projectID string, maxNodes int) (*GraphData, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// Diverse sampling: allocate quota per node type so the graph shows
		// structural relationships (CONTAINS, DEFINES) in addition to CALLS.
		pkgLimit := max(maxNodes*15/100, 20)
		ifaceLimit := max(maxNodes*10/100, 10)
		structLimit := max(maxNodes*20/100, 30)
		methodLimit := max(maxNodes*25/100, 50)
		funcLimit := maxNodes - pkgLimit - ifaceLimit - structLimit - methodLimit
		if funcLimit < 50 {
			funcLimit = 50
		}

		// NOT n:Deleted：渲染/状态读取忽略墓碑节点，避免已删节点带 stale layout_x 浮出
		// （task 202606130151 item 4：stale Deleted layout_x）。
		nodesQuery := `
			MATCH (n:Package) WHERE n.project_id = $projectId AND NOT n:Deleted RETURN n, elementId(n) AS eid LIMIT $pkgLimit
			UNION ALL
			MATCH (n:Interface) WHERE n.project_id = $projectId AND NOT n:Deleted RETURN n, elementId(n) AS eid LIMIT $ifaceLimit
			UNION ALL
			MATCH (n:Struct) WHERE n.project_id = $projectId AND NOT n:Deleted RETURN n, elementId(n) AS eid LIMIT $structLimit
			UNION ALL
			MATCH (n:Method) WHERE n.project_id = $projectId AND NOT n:Deleted RETURN n, elementId(n) AS eid LIMIT $methodLimit
			UNION ALL
			MATCH (n:Function) WHERE n.project_id = $projectId AND NOT n:Deleted RETURN n, elementId(n) AS eid LIMIT $funcLimit
		`
		nodesResult, err := tx.Run(ctx, nodesQuery, map[string]any{
			"projectId":   projectID,
			"pkgLimit":    pkgLimit,
			"ifaceLimit":  ifaceLimit,
			"structLimit": structLimit,
			"methodLimit": methodLimit,
			"funcLimit":   funcLimit,
		})
		if err != nil {
			return nil, err
		}

		nodes := make([]Node, 0)
		nodeIDs := make([]string, 0)
		for nodesResult.Next(ctx) {
			record := nodesResult.Record()
			nodeVal, _ := record.Get("n")
			eid, _ := record.Get("eid")
			if node, ok := nodeVal.(neo4j.Node); ok {
				id := fmt.Sprintf("%v", eid)
				nodes = append(nodes, mapNeo4jNodeWithID(node, id))
				nodeIDs = append(nodeIDs, id)
			}
		}

		if err := nodesResult.Err(); err != nil {
			return nil, err
		}

		// Query edges
		edgesQuery := `
			MATCH (a)-[r]->(b)
			WHERE a.project_id = $projectId AND b.project_id = $projectId
				AND elementId(a) IN $nodeIds AND elementId(b) IN $nodeIds
			RETURN elementId(a) AS source, elementId(b) AS target, type(r) AS type, properties(r) AS properties
			LIMIT $maxEdges
		`
		edgesResult, err := tx.Run(ctx, edgesQuery, map[string]any{
			"projectId": projectID,
			"maxEdges":  maxNodes * 3, // Approximate edge count
			"nodeIds":   nodeIDs,
		})
		if err != nil {
			return nil, err
		}

		edges := make([]Edge, 0)
		for edgesResult.Next(ctx) {
			record := edgesResult.Record()
			source, _ := record.Get("source")
			target, _ := record.Get("target")
			edgeType, _ := record.Get("type")
			props, _ := record.Get("properties")

			edge := Edge{
				Source: fmt.Sprintf("%v", source),
				Target: fmt.Sprintf("%v", target),
				Type:   fmt.Sprintf("%v", edgeType),
			}

			if propsMap, ok := props.(map[string]any); ok {
				edge.Properties = propsMap
			}

			edges = append(edges, edge)
		}

		if err := edgesResult.Err(); err != nil {
			return nil, err
		}

		return &GraphData{
			Nodes: nodes,
			Edges: edges,
		}, nil
	})

	if err != nil {
		return nil, err
	}

	return result.(*GraphData), nil
}

// EnsureIndexes creates recommended indexes for the graph schema.
func (c *Client) EnsureIndexes(ctx context.Context) error {
	indexes := []string{
		// 单属性 project_id 索引：复合索引 (project_id, id) 服务不了「仅 project_id 等值」的
		// 聚合查询（schema/统计类），339 万 Entity 库上实测全扫 ~2s/条、加此索引后毫秒级。
		"CREATE INDEX idx_entity_project IF NOT EXISTS FOR (n:Entity) ON (n.project_id)",
		"CREATE INDEX idx_entity_project_id IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.id)",
		"CREATE INDEX idx_package_project IF NOT EXISTS FOR (p:Package) ON (p.project_id)",
		"CREATE INDEX idx_function_project IF NOT EXISTS FOR (f:Function) ON (f.project_id)",
		"CREATE INDEX idx_struct_project IF NOT EXISTS FOR (s:Struct) ON (s.project_id)",
		"CREATE INDEX idx_interface_project IF NOT EXISTS FOR (i:Interface) ON (i.project_id)",
		"CREATE INDEX idx_method_project IF NOT EXISTS FOR (m:Method) ON (m.project_id)",
		"CREATE INDEX idx_file_project IF NOT EXISTS FOR (f:File) ON (f.project_id)",
		"CREATE INDEX idx_class_project IF NOT EXISTS FOR (c:Class) ON (c.project_id)",
		"CREATE INDEX idx_variable_project IF NOT EXISTS FOR (v:Variable) ON (v.project_id)",
		"CREATE INDEX idx_constant_project IF NOT EXISTS FOR (c:Constant) ON (c.project_id)",
		"CREATE INDEX idx_enum_project IF NOT EXISTS FOR (e:Enum) ON (e.project_id)",
		"CREATE INDEX idx_typealias_project IF NOT EXISTS FOR (t:TypeAlias) ON (t.project_id)",
		"CREATE INDEX idx_field_project IF NOT EXISTS FOR (f:Field) ON (f.project_id)",
		"CREATE INDEX idx_parameter_project IF NOT EXISTS FOR (p:Parameter) ON (p.project_id)",
		"CREATE INDEX idx_basicblock_project IF NOT EXISTS FOR (b:BasicBlock) ON (b.project_id)",
		"CREATE INDEX idx_module_project IF NOT EXISTS FOR (m:Module) ON (m.project_id)",
		"CREATE INDEX idx_namedtype_project IF NOT EXISTS FOR (t:NamedType) ON (t.project_id)",
		"CREATE INDEX idx_result_project IF NOT EXISTS FOR (r:Result) ON (r.project_id)",
		"CREATE INDEX idx_typeparam_project IF NOT EXISTS FOR (t:TypeParam) ON (t.project_id)",
		"CREATE INDEX idx_entity_qualified_name IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.qualified_name)",
		"CREATE INDEX idx_entity_file IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.file)",
		"CREATE INDEX idx_entity_project_community IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.community_id)",
		"CREATE INDEX idx_layout_community_project IF NOT EXISTS FOR (c:LayoutCommunity) ON (c.project_id, c.community_id)",
		"CREATE INDEX idx_layout_community_version IF NOT EXISTS FOR (c:LayoutCommunity) ON (c.project_id, c.layout_version, c.community_id)",
		"CREATE INDEX idx_layout_edge_route_version IF NOT EXISTS FOR (r:LayoutEdgeRoute) ON (r.project_id, r.layout_version, r.route_key)",
	}

	for _, idx := range indexes {
		_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
			_, err := tx.Run(ctx, idx, nil)
			return nil, err
		})
		if err != nil {
			slog.Warn("Failed to create index", "query", idx, "error", err)
		}
	}

	return nil
}

// EnsureVectorIndex creates the Neo4j vector index for entity embeddings.
func (c *Client) EnsureVectorIndex(ctx context.Context, dimensions int) error {
	query := fmt.Sprintf(`
		CREATE VECTOR INDEX entity_embedding IF NOT EXISTS
		FOR (n:Entity)
		ON (n.embedding)
		OPTIONS {indexConfig: {
			`+"`vector.dimensions`"+`: %d,
			`+"`vector.similarity_function`"+`: 'cosine'
		}}
	`, dimensions)

	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, query, nil)
		return nil, err
	})
	if err != nil {
		if isEquivalentVectorIndexAlreadyExists(err) {
			slog.Info("Vector index already exists with equivalent schema", "error", err)
			return nil
		}
		slog.Warn("Failed to create vector index", "error", err)
	}
	return err
}

func isEquivalentVectorIndexAlreadyExists(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "EquivalentSchemaRuleAlreadyExists") ||
		strings.Contains(msg, "equivalent index already exists") ||
		strings.Contains(msg, "An equivalent index already exists")
}

// EnsureFulltextIndex creates a fulltext index on Entity nodes for keyword search.
func (c *Client) EnsureFulltextIndex(ctx context.Context) error {
	query := `CREATE FULLTEXT INDEX entity_fulltext IF NOT EXISTS
		FOR (n:Entity)
		ON EACH [n.name, n.qualified_name, n.signature]`

	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, query, nil)
		return nil, err
	})
	if err != nil {
		slog.Warn("Failed to create fulltext index", "error", err)
	}
	return err
}

// FulltextSearch executes a fulltext keyword search on Entity nodes.
func (c *Client) FulltextSearch(ctx context.Context, projectID string, query string, topK int) ([]VectorSearchResult, error) {
	if query == "" {
		return nil, nil
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			CALL db.index.fulltext.queryNodes('entity_fulltext', $query)
			YIELD node, score
			WHERE node.project_id = $projectId
			RETURN node, score,
			       [l IN labels(node) WHERE l <> 'Entity' | l] AS types
			ORDER BY score DESC
			LIMIT $topK
		`, map[string]any{
			"query":     query,
			"projectId": projectID,
			"topK":      topK,
		})
		if err != nil {
			return nil, err
		}

		var results []VectorSearchResult
		for cursor.Next(ctx) {
			record := cursor.Record()
			nodeVal, _ := record.Get("node")
			scoreVal, _ := record.Get("score")
			typesVal, _ := record.Get("types")

			n, ok := nodeVal.(neo4j.Node)
			if !ok {
				continue
			}

			entityType := "Entity"
			if types, ok := typesVal.([]any); ok && len(types) > 0 {
				if t, ok := types[0].(string); ok {
					entityType = t
				}
			}

			r := VectorSearchResult{
				EntityID:      getStringProp(n.Props, "id"),
				Name:          getStringProp(n.Props, "name"),
				QualifiedName: getStringProp(n.Props, "qualified_name"),
				EntityType:    entityType,
				File:          getStringProp(n.Props, "file"),
				StartLine:     getIntProp(n.Props, "start_line"),
				EndLine:       getIntProp(n.Props, "end_line"),
				Signature:     getStringProp(n.Props, "signature"),
			}
			if s, ok := scoreVal.(float64); ok {
				r.Score = s
			}
			results = append(results, r)
		}
		return results, cursor.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("fulltext search failed: %w", err)
	}
	return result.([]VectorSearchResult), nil
}

// GetParentEntity retrieves the parent struct/class of a method entity.
func (c *Client) GetParentEntity(ctx context.Context, projectID string, entityID string) (*VectorSearchResult, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (m:Entity {id: $id, project_id: $projectId})<-[:HAS_METHOD]-(parent:Entity)
			RETURN parent,
			       [l IN labels(parent) WHERE l <> 'Entity' | l] AS types
			LIMIT 1
		`, map[string]any{
			"id":        entityID,
			"projectId": projectID,
		})
		if err != nil {
			return nil, err
		}
		if !cursor.Next(ctx) {
			return (*VectorSearchResult)(nil), cursor.Err()
		}
		record := cursor.Record()
		nodeVal, _ := record.Get("parent")
		typesVal, _ := record.Get("types")

		n, ok := nodeVal.(neo4j.Node)
		if !ok {
			return (*VectorSearchResult)(nil), nil
		}

		entityType := "Entity"
		if types, ok := typesVal.([]any); ok && len(types) > 0 {
			if t, ok := types[0].(string); ok {
				entityType = t
			}
		}

		r := &VectorSearchResult{
			EntityID:      getStringProp(n.Props, "id"),
			Name:          getStringProp(n.Props, "name"),
			QualifiedName: getStringProp(n.Props, "qualified_name"),
			EntityType:    entityType,
			File:          getStringProp(n.Props, "file"),
			StartLine:     getIntProp(n.Props, "start_line"),
			EndLine:       getIntProp(n.Props, "end_line"),
			Signature:     getStringProp(n.Props, "signature"),
		}
		return r, cursor.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("get parent entity failed: %w", err)
	}
	if result == nil {
		return nil, nil
	}
	return result.(*VectorSearchResult), nil
}

// VectorSearchResult contains a node and its similarity score.
type VectorSearchResult struct {
	EntityID      string
	Name          string
	QualifiedName string
	EntityType    string
	File          string
	StartLine     int
	EndLine       int
	Score         float64
	Signature     string
}

// VectorSearch performs a semantic similarity search using the Neo4j vector index.
func (c *Client) VectorSearch(ctx context.Context, projectID string, queryEmbedding []float32, topK int) ([]VectorSearchResult, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			CALL db.index.vector.queryNodes('entity_embedding', $topK, $queryEmbedding)
			YIELD node, score
			WHERE node.project_id = $projectId
			RETURN node, score,
			       [l IN labels(node) WHERE l <> 'Entity' | l] AS types
			ORDER BY score DESC
		`, map[string]any{
			"topK":           topK,
			"queryEmbedding": queryEmbedding,
			"projectId":      projectID,
		})
		if err != nil {
			return nil, err
		}

		var results []VectorSearchResult
		for cursor.Next(ctx) {
			record := cursor.Record()
			nodeVal, _ := record.Get("node")
			scoreVal, _ := record.Get("score")
			typesVal, _ := record.Get("types")

			n, ok := nodeVal.(neo4j.Node)
			if !ok {
				continue
			}

			entityType := "Entity"
			if types, ok := typesVal.([]any); ok && len(types) > 0 {
				if t, ok := types[0].(string); ok {
					entityType = t
				}
			}

			r := VectorSearchResult{
				EntityID:      getStringProp(n.Props, "id"),
				Name:          getStringProp(n.Props, "name"),
				QualifiedName: getStringProp(n.Props, "qualified_name"),
				EntityType:    entityType,
				File:          getStringProp(n.Props, "file"),
				StartLine:     getIntProp(n.Props, "start_line"),
				EndLine:       getIntProp(n.Props, "end_line"),
				Signature:     getStringProp(n.Props, "signature"),
			}
			if s, ok := scoreVal.(float64); ok {
				r.Score = s
			}
			results = append(results, r)
		}
		return results, cursor.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("vector search failed: %w", err)
	}
	return result.([]VectorSearchResult), nil
}

// WriteEmbeddings writes embedding vectors to Entity nodes in batches.
func (c *Client) WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error {
	rows := make([]map[string]any, 0, len(embeddings))
	for entityID, emb := range embeddings {
		rows = append(rows, map[string]any{
			"id":         entityID,
			"embedding":  emb,
			"project_id": projectID,
		})
	}
	sort.Slice(rows, func(i, j int) bool {
		return fmt.Sprint(rows[i]["id"]) < fmt.Sprint(rows[j]["id"])
	})

	const batchSize = 100
	return c.writeBatches(ctx, `
				UNWIND $rows AS row
				MATCH (n:Entity {id: row.id, project_id: row.project_id})
				SET n.embedding = row.embedding
		`, rows, batchSize, nil)
}

// GetEntityTextsForEmbedding retrieves entity text representations for generating embeddings.
// Only retrieves Function, Method, Struct, Interface, and Package entities.
func (c *Client) GetEntityTextsForEmbedding(ctx context.Context, projectID string) (map[string]string, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId
			  AND n.embedding IS NULL
			  AND any(l IN labels(n) WHERE l IN ['Function', 'Method', 'Struct', 'Interface', 'Package'])
			RETURN n.id AS id, n.name AS name, n.qualified_name AS qname,
			       n.file AS file, n.start_line AS start_line, n.end_line AS end_line,
			       n.signature AS signature,
			       [l IN labels(n) WHERE l <> 'Entity' | l] AS types
			LIMIT 1000
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}

		texts := make(map[string]string)
		for cursor.Next(ctx) {
			record := cursor.Record()
			id, _ := record.Get("id")
			name, _ := record.Get("name")
			qname, _ := record.Get("qname")
			file, _ := record.Get("file")
			sig, _ := record.Get("signature")
			typesVal, _ := record.Get("types")

			idStr, _ := id.(string)
			if idStr == "" {
				continue
			}

			entityType := "Entity"
			if types, ok := typesVal.([]any); ok && len(types) > 0 {
				if t, ok := types[0].(string); ok {
					entityType = t
				}
			}

			// Build a text representation for embedding
			var parts []string
			parts = append(parts, entityType+":")
			if q, ok := qname.(string); ok && q != "" {
				parts = append(parts, q)
			} else if n, ok := name.(string); ok && n != "" {
				parts = append(parts, n)
			}
			if s, ok := sig.(string); ok && s != "" {
				parts = append(parts, "signature: "+s)
			}
			if f, ok := file.(string); ok && f != "" {
				parts = append(parts, "file: "+f)
			}

			text := ""
			for i, p := range parts {
				if i > 0 {
					text += " "
				}
				text += p
			}
			texts[idStr] = text
		}
		return texts, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.(map[string]string), nil
}

// GetNeighborEntities retrieves 1-hop neighbor entity IDs for the given entities.
func (c *Client) GetNeighborEntities(ctx context.Context, projectID string, entityIDs []string) (map[string][]string, error) {
	if len(entityIDs) == 0 {
		return nil, nil
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			UNWIND $ids AS eid
			MATCH (n:Entity {id: eid, project_id: $projectId})-[r]-(neighbor:Entity)
			WHERE neighbor.project_id = $projectId
			RETURN eid, collect(DISTINCT neighbor.id) AS neighbors
		`, map[string]any{
			"ids":       entityIDs,
			"projectId": projectID,
		})
		if err != nil {
			return nil, err
		}
		neighbors := make(map[string][]string)
		for cursor.Next(ctx) {
			record := cursor.Record()
			eid, _ := record.Get("eid")
			nbs, _ := record.Get("neighbors")
			eidStr, _ := eid.(string)
			if eidStr == "" {
				continue
			}
			if nbList, ok := nbs.([]any); ok {
				for _, nb := range nbList {
					if nbStr, ok := nb.(string); ok {
						neighbors[eidStr] = append(neighbors[eidStr], nbStr)
					}
				}
			}
		}
		return neighbors, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.(map[string][]string), nil
}

// GetNeighborEntitiesByElementID retrieves 1-hop neighbor element IDs for entities
// addressed by Neo4j elementId. It is the explorer-facing sibling of
// GetNeighborEntities: the REST explorer speaks the elementId namespace (catalog /
// search / subgraph all return elementIds), while GetNeighborEntities stays on the
// property `id` namespace for the RAG retriever. elementId lookups seek directly by
// node identity, so this never falls back to a label scan.
func (c *Client) GetNeighborEntitiesByElementID(ctx context.Context, projectID string, elementIDs []string) (map[string][]string, error) {
	if len(elementIDs) == 0 {
		return nil, nil
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			UNWIND $ids AS eid
			MATCH (n)
			WHERE elementId(n) = eid AND n.project_id = $projectId AND NOT n:Deleted
			MATCH (n)-[r]-(neighbor)
			WHERE neighbor.project_id = $projectId AND NOT neighbor:Deleted
			RETURN eid, collect(DISTINCT elementId(neighbor)) AS neighbors
		`, map[string]any{
			"ids":       elementIDs,
			"projectId": projectID,
		})
		if err != nil {
			return nil, err
		}
		neighbors := make(map[string][]string)
		for cursor.Next(ctx) {
			record := cursor.Record()
			eid, _ := record.Get("eid")
			nbs, _ := record.Get("neighbors")
			eidStr, _ := eid.(string)
			if eidStr == "" {
				continue
			}
			if nbList, ok := nbs.([]any); ok {
				for _, nb := range nbList {
					if nbStr, ok := nb.(string); ok {
						neighbors[eidStr] = append(neighbors[eidStr], nbStr)
					}
				}
			}
		}
		return neighbors, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.(map[string][]string), nil
}

// ResolveEntityElementIDs maps Neo4j element IDs to each entity's traversal key —
// the stable property `id` when present, else qualified_name. It bridges explorer
// inputs (elementId namespace) into seams that speak the property namespace, such
// as path traversal. Unknown element IDs are absent from the result map.
func (c *Client) ResolveEntityElementIDs(ctx context.Context, projectID string, elementIDs []string) (map[string]string, error) {
	if len(elementIDs) == 0 {
		return map[string]string{}, nil
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			UNWIND $ids AS eid
			MATCH (n)
			WHERE elementId(n) = eid AND n.project_id = $projectId
			RETURN eid, coalesce(n.id, '') AS id, coalesce(n.qualified_name, '') AS qname
		`, map[string]any{
			"ids":       elementIDs,
			"projectId": projectID,
		})
		if err != nil {
			return nil, err
		}
		resolved := make(map[string]string)
		for cursor.Next(ctx) {
			record := cursor.Record()
			eid, _ := record.Get("eid")
			id, _ := record.Get("id")
			qname, _ := record.Get("qname")
			eidStr, _ := eid.(string)
			if eidStr == "" {
				continue
			}
			if idStr, _ := id.(string); idStr != "" {
				resolved[eidStr] = idStr
				continue
			}
			if qnameStr, _ := qname.(string); qnameStr != "" {
				resolved[eidStr] = qnameStr
			}
		}
		return resolved, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.(map[string]string), nil
}

// GetCommunityMembers returns the top-degree members of a layout community as a
// subgraph (nodes + edges among them), in the elementId namespace. Selection is
// bounded by limit; drill-down from the explorer's community overview.
func (c *Client) GetCommunityMembers(ctx context.Context, projectID, communityID string, limit int) (*GraphData, error) {
	if communityID == "" {
		return &GraphData{}, nil
	}
	if limit <= 0 {
		limit = 60
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId AND n.community_id = $cid AND NOT n:Deleted
			WITH n, COUNT { (n)--() } AS degree
			ORDER BY degree DESC
			LIMIT $limit
			RETURN elementId(n) AS id
		`, map[string]any{
			"projectId": projectID,
			"cid":       communityID,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}
		var ids []string
		for cursor.Next(ctx) {
			record := cursor.Record()
			id, _ := record.Get("id")
			if idStr, ok := id.(string); ok && idStr != "" {
				ids = append(ids, idStr)
			}
		}
		return ids, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	ids := result.([]string)
	if len(ids) == 0 {
		return &GraphData{}, nil
	}
	// 复用既有子图查询补节点详情与成员间全部边（同一 elementId 空间）。
	return c.GetSubgraphByEntityIDs(ctx, projectID, ids)
}

func getStringProp(props map[string]any, key string) string {
	if v, ok := props[key]; ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return ""
}

func getIntProp(props map[string]any, key string) int {
	if v, ok := props[key]; ok {
		switch n := v.(type) {
		case int64:
			return int(n)
		case int:
			return n
		case float64:
			return int(n)
		}
	}
	return 0
}

// mapNeo4jNode converts a Neo4j node to our Node type.
func mapNeo4jNode(n neo4j.Node) Node {
	// Pick the first non-"Entity" label as the specific type (e.g. Function, Method, Struct).
	// Nodes typically have labels like ["Entity", "Function"]; "Entity" is the generic supertype.
	nodeType := "Entity"
	for _, label := range n.Labels {
		if label != "Entity" {
			nodeType = label
			break
		}
	}

	props := make(map[string]any)
	for k, v := range n.Props {
		props[k] = v
	}

	id := ""
	if idVal, ok := props["id"]; ok {
		id = fmt.Sprintf("%v", idVal)
	}

	name := ""
	if nameVal, ok := props["name"]; ok {
		name = fmt.Sprintf("%v", nameVal)
	}

	return Node{
		ID:         id,
		Type:       nodeType,
		Name:       name,
		Properties: props,
	}
}

func mapNeo4jNodeWithID(n neo4j.Node, idOverride string) Node {
	node := mapNeo4jNode(n)
	if strings.TrimSpace(idOverride) != "" {
		node.ID = idOverride
	}
	return node
}

// GraphData represents graph query results.
type GraphData struct {
	Nodes []Node `json:"nodes"`
	Edges []Edge `json:"edges"`
}

// Node represents a graph node.
type Node struct {
	ID         string         `json:"id"`
	Type       string         `json:"type"`
	Name       string         `json:"name"`
	Properties map[string]any `json:"properties,omitempty"`
}

// Edge represents a graph edge.
type Edge struct {
	Source     string         `json:"source"`
	Target     string         `json:"target"`
	Type       string         `json:"type"`
	Properties map[string]any `json:"properties,omitempty"`
}

// GraphInsights stores project-level hotspot analytics derived from graph data.
type GraphInsights struct {
	Summary           GraphInsightsSummary
	HotLibraries      []HotspotItem
	HotPackages       []HotspotItem
	HotFiles          []HotspotItem
	HotFunctions      []HotspotItem
	CrossPackageCalls []CallPairItem
	EntryFunctions    []HotspotItem
	CyclicPackages    []CycleItem
}

// GraphInsightsSummary stores coarse project-level graph counts.
type GraphInsightsSummary struct {
	Packages   int
	Functions  int
	Methods    int
	Calls      int
	References int
	Reads      int
	Writes     int
}

// HotspotItem is a ranked entity insight entry.
type HotspotItem struct {
	ID            string
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	EntityCount   int
	IncomingCalls int
	OutgoingCalls int
	References    int
	Score         int
}

// CallPairItem represents a ranked cross-group call pair.
type CallPairItem struct {
	Source string
	Target string
	Calls  int
	Score  int
}

// CycleItem represents a bidirectional package dependency.
type CycleItem struct {
	Left       string
	Right      string
	CallsLeft  int
	CallsRight int
	Score      int
}

// InsightSelector identifies a clicked insight item.
type InsightSelector struct {
	Kind   string
	ID     string
	Key    string
	Target string
}

// InsightDrilldown stores incoming/outgoing detail for a selected insight item.
type InsightDrilldown struct {
	Kind     string
	Title    string
	Subtitle string
	Outgoing []DrilldownLink
	Incoming []DrilldownLink
}

// DrilldownLink is a generic incoming/outgoing relation entry.
type DrilldownLink struct {
	ID            string
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	Calls         int
}

// GetProjectInsights derives ranked hotspot analytics for a project.
func (c *Client) GetProjectInsights(ctx context.Context, projectID string, limit int) (*GraphInsights, error) {
	if limit <= 0 {
		limit = 5
	}

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		summary, err := readInsightsSummary(ctx, tx, projectID)
		if err != nil {
			return nil, err
		}
		hotLibraries, err := readHotspotItems(ctx, tx, hotLibrariesQuery, projectID, limit)
		if err != nil {
			return nil, err
		}
		hotPackages, err := readHotspotItems(ctx, tx, hotPackagesQuery, projectID, limit)
		if err != nil {
			return nil, err
		}
		hotFiles, err := readHotspotItems(ctx, tx, hotFilesQuery, projectID, limit)
		if err != nil {
			return nil, err
		}
		functionCandidateLimit := limit * 24
		if functionCandidateLimit < limit {
			functionCandidateLimit = limit
		}
		functionMetrics, err := readFunctionMetrics(ctx, tx, projectID, functionCandidateLimit)
		if err != nil {
			return nil, err
		}
		candidateLimit := limit * 24
		if candidateLimit < limit {
			candidateLimit = limit
		}
		crossPackageCalls, err := readCallPairs(ctx, tx, crossPackageCallsQuery, projectID, candidateLimit)
		if err != nil {
			return nil, err
		}
		return &GraphInsights{
			Summary:           summary,
			HotLibraries:      hotLibraries,
			HotPackages:       hotPackages,
			HotFiles:          hotFiles,
			HotFunctions:      deriveHotFunctions(functionMetrics, limit),
			CrossPackageCalls: trimCallPairs(crossPackageCalls, limit),
			EntryFunctions:    deriveEntryFunctions(functionMetrics, limit),
			CyclicPackages:    deriveCycles(crossPackageCalls, limit),
		}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*GraphInsights), nil
}

// GetInsightDrilldown returns incoming/outgoing detail for a selected insight.
func (c *Client) GetInsightDrilldown(ctx context.Context, projectID string, selector InsightSelector, limit int) (*InsightDrilldown, error) {
	if limit <= 0 {
		limit = 12
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		switch selector.Kind {
		case "function":
			return readFunctionDrilldown(ctx, tx, projectID, selector.ID, limit)
		case "package":
			return readPackageDrilldown(ctx, tx, projectID, selector.Key, limit)
		case "library":
			return readLibraryDrilldown(ctx, tx, projectID, selector.Key, limit)
		case "file":
			return readFileDrilldown(ctx, tx, projectID, selector.Key, limit)
		case "cross_package":
			return readPackagePairDrilldown(ctx, tx, projectID, selector.Key, selector.Target, limit, "cross_package")
		case "cycle":
			return readPackagePairDrilldown(ctx, tx, projectID, selector.Key, selector.Target, limit, "cycle")
		default:
			return nil, fmt.Errorf("unsupported drilldown kind: %s", selector.Kind)
		}
	})
	if err != nil {
		return nil, err
	}
	return result.(*InsightDrilldown), nil
}

const hotLibrariesQuery = `
	MATCH (p:Package)
	WHERE p.project_id = $projectId
	WITH p,
		CASE
			WHEN coalesce(p.qualified_name, '') CONTAINS '/' THEN split(p.qualified_name, '/')[0]
			WHEN coalesce(p.qualified_name, '') CONTAINS '.' THEN split(p.qualified_name, '.')[0]
			WHEN coalesce(p.name, '') <> '' THEN p.name
			ELSE 'unknown'
		END AS library
	OPTIONAL MATCH (p)-[:CONTAINS]->(member)
	WHERE member.project_id = $projectId
	WITH library, collect(DISTINCT member) AS members, count(DISTINCT member) AS entity_count
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(member)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (member)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		'' AS id,
		library AS name,
		library AS qualified_name,
		'' AS file,
		'Library' AS node_type,
		entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		entity_count + incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS score
	ORDER BY score DESC, entity_count DESC, name ASC
	LIMIT $limit
`

const hotPackagesQuery = `
	MATCH (p:Package)
	WHERE p.project_id = $projectId
	OPTIONAL MATCH (p)-[:CONTAINS]->(member)
	WHERE member.project_id = $projectId
	WITH p, collect(DISTINCT member) AS members, count(DISTINCT member) AS entity_count
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(member)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (member)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		coalesce(toString(elementId(p)), '') AS id,
		coalesce(p.name, 'unknown') AS name,
		coalesce(p.qualified_name, p.name, '') AS qualified_name,
		'' AS file,
		'Package' AS node_type,
		entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		entity_count + incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS score
	ORDER BY score DESC, entity_count DESC, name ASC
	LIMIT $limit
`

const hotFilesQuery = `
	MATCH (n:Entity)
	WHERE n.project_id = $projectId
		AND coalesce(trim(toString(n.file)), '') <> ''
	WITH
		CASE
			WHEN toString(n.file) CONTAINS ':' THEN split(toString(n.file), ':')[0]
			ELSE toString(n.file)
		END AS file,
		collect(DISTINCT n) AS nodes,
		count(DISTINCT n) AS entity_count
	CALL {
		WITH nodes
		UNWIND nodes AS node
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(node)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH nodes
		UNWIND nodes AS node
		OPTIONAL MATCH (node)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		'' AS id,
		file AS name,
		'' AS qualified_name,
		file AS file,
		'File' AS node_type,
		entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		entity_count + incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS score
	ORDER BY score DESC, entity_count DESC, name ASC
	LIMIT $limit
`

const functionMetricsQuery = `
	MATCH (n:Entity)
	WHERE n.project_id = $projectId
		AND any(label IN labels(n) WHERE label IN ['Function', 'Method'])
	CALL {
		WITH n
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(n)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH n
		OPTIONAL MATCH (n)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		coalesce(toString(elementId(n)), '') AS id,
		coalesce(n.name, 'unknown') AS name,
		coalesce(n.qualified_name, n.name, '') AS qualified_name,
		coalesce(toString(n.file), '') AS file,
		coalesce([label IN labels(n) WHERE label <> 'Entity'][0], 'Function') AS node_type,
		1 AS entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS activity_score,
		CASE
			WHEN outgoing_calls <= 0 THEN 0
			ELSE outgoing_calls * 3 - incoming_calls
		END AS entry_score,
		incoming_calls + outgoing_calls + incoming_refs + outgoing_refs +
			CASE
				WHEN outgoing_calls <= 0 THEN 0
				ELSE outgoing_calls * 3 - incoming_calls
			END AS rank_score
	ORDER BY rank_score DESC, outgoing_calls DESC, incoming_calls DESC, name ASC
	LIMIT $limit
`

var crossPackageCallsQuery = fmt.Sprintf(`
	MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
	WHERE src.project_id = $projectId
		AND dst.project_id = $projectId
		AND NOT src:Deleted AND NOT dst:Deleted
		AND coalesce(src.file, '') <> '' AND coalesce(dst.file, '') <> ''
	WITH %s AS source,
	     %s AS target,
	     count(r) AS calls
	WHERE source <> target
		AND source <> ''
		AND target <> ''
	RETURN source, target, calls, calls AS score
	ORDER BY calls DESC, source ASC, target ASC
	LIMIT $limit
`, entityPackageExpr("src"), entityPackageExpr("dst"))

func readInsightsSummary(ctx context.Context, tx neo4j.ManagedTransaction, projectID string) (GraphInsightsSummary, error) {
	query := `
		CALL {
			MATCH (p:Package) WHERE p.project_id = $projectId
			RETURN count(p) AS packages
		}
		CALL {
			MATCH (f:Function) WHERE f.project_id = $projectId
			RETURN count(f) AS functions
		}
		CALL {
			MATCH (m:Method) WHERE m.project_id = $projectId
			RETURN count(m) AS methods
		}
		CALL {
			MATCH (src:Entity)-[r:CALLS]->()
			WHERE src.project_id = $projectId
			RETURN count(r) AS calls
		}
		CALL {
			MATCH (src:Entity)-[r:REFERENCES]->()
			WHERE src.project_id = $projectId
			RETURN count(r) AS references
		}
		CALL {
			MATCH (src:Entity)-[r:READS]->()
			WHERE src.project_id = $projectId
			RETURN count(r) AS reads
		}
		CALL {
			MATCH (src:Entity)-[r:WRITES]->()
			WHERE src.project_id = $projectId
			RETURN count(r) AS writes
		}
		RETURN packages, functions, methods, calls, references, reads, writes
	`
	cursor, err := tx.Run(ctx, query, map[string]any{"projectId": projectID})
	if err != nil {
		return GraphInsightsSummary{}, err
	}
	record, err := cursor.Single(ctx)
	if err != nil {
		return GraphInsightsSummary{}, err
	}
	return GraphInsightsSummary{
		Packages:   asInt(record, "packages"),
		Functions:  asInt(record, "functions"),
		Methods:    asInt(record, "methods"),
		Calls:      asInt(record, "calls"),
		References: asInt(record, "references"),
		Reads:      asInt(record, "reads"),
		Writes:     asInt(record, "writes"),
	}, nil
}

func readHotspotItems(ctx context.Context, tx neo4j.ManagedTransaction, query, projectID string, limit int) ([]HotspotItem, error) {
	cursor, err := tx.Run(ctx, query, map[string]any{
		"projectId": projectID,
		"limit":     limit,
	})
	if err != nil {
		return nil, err
	}

	items := make([]HotspotItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, HotspotItem{
			ID:            asString(record, "id"),
			Name:          asString(record, "name"),
			QualifiedName: asString(record, "qualified_name"),
			File:          asString(record, "file"),
			NodeType:      asString(record, "node_type"),
			EntityCount:   asInt(record, "entity_count"),
			IncomingCalls: asInt(record, "incoming_calls"),
			OutgoingCalls: asInt(record, "outgoing_calls"),
			References:    asInt(record, "references"),
			Score:         asInt(record, "score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func readFunctionMetrics(ctx context.Context, tx neo4j.ManagedTransaction, projectID string, limit int) ([]HotspotItem, error) {
	cursor, err := tx.Run(ctx, functionMetricsQuery, map[string]any{
		"projectId": projectID,
		"limit":     limit,
	})
	if err != nil {
		return nil, err
	}

	items := make([]HotspotItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, HotspotItem{
			ID:            asString(record, "id"),
			Name:          asString(record, "name"),
			QualifiedName: asString(record, "qualified_name"),
			File:          asString(record, "file"),
			NodeType:      asString(record, "node_type"),
			EntityCount:   asInt(record, "entity_count"),
			IncomingCalls: asInt(record, "incoming_calls"),
			OutgoingCalls: asInt(record, "outgoing_calls"),
			References:    asInt(record, "references"),
			Score:         asInt(record, "activity_score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func readCallPairs(ctx context.Context, tx neo4j.ManagedTransaction, query, projectID string, limit int) ([]CallPairItem, error) {
	cursor, err := tx.Run(ctx, query, map[string]any{"projectId": projectID, "limit": limit})
	if err != nil {
		return nil, err
	}
	items := make([]CallPairItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, CallPairItem{
			Source: asString(record, "source"),
			Target: asString(record, "target"),
			Calls:  asInt(record, "calls"),
			Score:  asInt(record, "score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func trimCallPairs(items []CallPairItem, limit int) []CallPairItem {
	if limit <= 0 || len(items) <= limit {
		return items
	}
	return items[:limit]
}

func deriveCycles(items []CallPairItem, limit int) []CycleItem {
	if len(items) == 0 || limit <= 0 {
		return nil
	}

	lookup := make(map[string]int, len(items))
	for _, item := range items {
		lookup[item.Source+"\x00"+item.Target] = item.Calls
	}

	cycles := make([]CycleItem, 0, limit)
	seen := make(map[string]struct{}, limit)
	for _, item := range items {
		reverseCalls, ok := lookup[item.Target+"\x00"+item.Source]
		if !ok {
			continue
		}
		left, right := item.Source, item.Target
		callsLeft, callsRight := item.Calls, reverseCalls
		if right < left {
			left, right = right, left
			callsLeft, callsRight = reverseCalls, item.Calls
		}
		key := left + "\x00" + right
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		cycles = append(cycles, CycleItem{
			Left:       left,
			Right:      right,
			CallsLeft:  callsLeft,
			CallsRight: callsRight,
			Score:      callsLeft + callsRight,
		})
	}

	sort.Slice(cycles, func(i, j int) bool {
		if cycles[i].Score != cycles[j].Score {
			return cycles[i].Score > cycles[j].Score
		}
		if cycles[i].Left != cycles[j].Left {
			return cycles[i].Left < cycles[j].Left
		}
		return cycles[i].Right < cycles[j].Right
	})

	if len(cycles) > limit {
		return cycles[:limit]
	}
	return cycles
}

func deriveHotFunctions(items []HotspotItem, limit int) []HotspotItem {
	ranked := append([]HotspotItem(nil), items...)
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].Score != ranked[j].Score {
			return ranked[i].Score > ranked[j].Score
		}
		if ranked[i].IncomingCalls != ranked[j].IncomingCalls {
			return ranked[i].IncomingCalls > ranked[j].IncomingCalls
		}
		if ranked[i].OutgoingCalls != ranked[j].OutgoingCalls {
			return ranked[i].OutgoingCalls > ranked[j].OutgoingCalls
		}
		return ranked[i].QualifiedName < ranked[j].QualifiedName
	})
	if len(ranked) > limit {
		return ranked[:limit]
	}
	return ranked
}

func deriveEntryFunctions(items []HotspotItem, limit int) []HotspotItem {
	ranked := make([]HotspotItem, 0, len(items))
	for _, item := range items {
		if item.OutgoingCalls <= 0 {
			continue
		}
		clone := item
		clone.Score = item.OutgoingCalls*3 - item.IncomingCalls
		ranked = append(ranked, clone)
	}
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].Score != ranked[j].Score {
			return ranked[i].Score > ranked[j].Score
		}
		if ranked[i].OutgoingCalls != ranked[j].OutgoingCalls {
			return ranked[i].OutgoingCalls > ranked[j].OutgoingCalls
		}
		if ranked[i].IncomingCalls != ranked[j].IncomingCalls {
			return ranked[i].IncomingCalls < ranked[j].IncomingCalls
		}
		return ranked[i].QualifiedName < ranked[j].QualifiedName
	})
	if len(ranked) > limit {
		return ranked[:limit]
	}
	return ranked
}

func readFunctionDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, elementID string, limit int) (*InsightDrilldown, error) {
	metaQuery := `
		MATCH (n)
		WHERE n.project_id = $projectId AND elementId(n) = $elementId
		RETURN coalesce(n.qualified_name, n.name, 'unknown') AS title,
		       coalesce([label IN labels(n) WHERE label <> 'Entity'][0], 'Function') AS node_type
	`
	meta, err := readSingleDrilldownMeta(ctx, tx, metaQuery, map[string]any{"projectId": projectID, "elementId": elementID})
	if err != nil {
		return nil, err
	}
	outgoing, err := readDrilldownLinks(ctx, tx, `
		MATCH (n)-[r:CALLS]->(target)
		WHERE n.project_id = $projectId AND elementId(n) = $elementId AND target.project_id = $projectId
		RETURN coalesce(toString(elementId(target)), '') AS id,
		       coalesce(target.name, 'unknown') AS name,
		       coalesce(target.qualified_name, target.name, '') AS qualified_name,
		       coalesce(toString(target.file), '') AS file,
		       coalesce([label IN labels(target) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "elementId": elementID, "limit": limit})
	if err != nil {
		return nil, err
	}
	incoming, err := readDrilldownLinks(ctx, tx, `
		MATCH (source)-[r:CALLS]->(n)
		WHERE n.project_id = $projectId AND elementId(n) = $elementId AND source.project_id = $projectId
		RETURN coalesce(toString(elementId(source)), '') AS id,
		       coalesce(source.name, 'unknown') AS name,
		       coalesce(source.qualified_name, source.name, '') AS qualified_name,
		       coalesce(toString(source.file), '') AS file,
		       coalesce([label IN labels(source) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "elementId": elementID, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "function", Title: meta.Title, Subtitle: meta.Subtitle, Outgoing: outgoing, Incoming: incoming}, nil
}

func readPackageDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, qualifiedName string, limit int) (*InsightDrilldown, error) {
	title := qualifiedName
	outgoingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_package,
		     %s AS target_package,
		     count(r) AS calls
		WHERE source_package = $qualifiedName
		  AND target_package <> $qualifiedName
		  AND target_package <> ''
		RETURN '' AS id,
		       target_package AS name,
		       target_package AS qualified_name,
		       '' AS file,
		       'Package' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	outgoing, err := readDrilldownLinks(ctx, tx, outgoingQuery, map[string]any{"projectId": projectID, "qualifiedName": qualifiedName, "limit": limit})
	if err != nil {
		return nil, err
	}
	incomingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_package,
		     %s AS target_package,
		     count(r) AS calls
		WHERE target_package = $qualifiedName
		  AND source_package <> $qualifiedName
		  AND source_package <> ''
		RETURN '' AS id,
		       source_package AS name,
		       source_package AS qualified_name,
		       '' AS file,
		       'Package' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	incoming, err := readDrilldownLinks(ctx, tx, incomingQuery, map[string]any{"projectId": projectID, "qualifiedName": qualifiedName, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "package", Title: title, Subtitle: "Package call view", Outgoing: outgoing, Incoming: incoming}, nil
}

func readLibraryDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, library string, limit int) (*InsightDrilldown, error) {
	outgoingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_library,
		     %s AS target_library,
		     count(r) AS calls
		WHERE source_library = $library
		  AND target_library <> $library
		  AND target_library <> ''
		RETURN '' AS id,
		       target_library AS name,
		       target_library AS qualified_name,
		       '' AS file,
		       'Library' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityLibraryExpr(entityPackageExpr("src")), entityLibraryExpr(entityPackageExpr("dst")))
	outgoing, err := readDrilldownLinks(ctx, tx, outgoingQuery, map[string]any{"projectId": projectID, "library": library, "limit": limit})
	if err != nil {
		return nil, err
	}
	incomingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_library,
		     %s AS target_library,
		     count(r) AS calls
		WHERE target_library = $library
		  AND source_library <> $library
		  AND source_library <> ''
		RETURN '' AS id,
		       source_library AS name,
		       source_library AS qualified_name,
		       '' AS file,
		       'Library' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityLibraryExpr(entityPackageExpr("src")), entityLibraryExpr(entityPackageExpr("dst")))
	incoming, err := readDrilldownLinks(ctx, tx, incomingQuery, map[string]any{"projectId": projectID, "library": library, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "library", Title: library, Subtitle: "Library dependency view", Outgoing: outgoing, Incoming: incoming}, nil
}

func readFileDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, file string, limit int) (*InsightDrilldown, error) {
	outgoing, err := readDrilldownLinks(ctx, tx, `
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) = $file
		  AND (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) <> $file
		RETURN '' AS id,
		       (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) AS name,
		       '' AS qualified_name,
		       (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) AS file,
		       'File' AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, file ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "file": file, "limit": limit})
	if err != nil {
		return nil, err
	}
	incoming, err := readDrilldownLinks(ctx, tx, `
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) = $file
		  AND (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) <> $file
		RETURN '' AS id,
		       (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) AS name,
		       '' AS qualified_name,
		       (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) AS file,
		       'File' AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, file ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "file": file, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "file", Title: file, Subtitle: "File dependency view", Outgoing: outgoing, Incoming: incoming}, nil
}

func readPackagePairDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, source, target string, limit int, kind string) (*InsightDrilldown, error) {
	outgoingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND %s = $source
		  AND %s = $target
		RETURN coalesce(toString(elementId(dst)), '') AS id,
		       coalesce(dst.name, 'unknown') AS name,
		       coalesce(dst.qualified_name, dst.name, '') AS qualified_name,
		       coalesce(toString(dst.file), '') AS file,
		       coalesce([label IN labels(dst) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	outgoing, err := readDrilldownLinks(ctx, tx, outgoingQuery, map[string]any{"projectId": projectID, "source": source, "target": target, "limit": limit})
	if err != nil {
		return nil, err
	}
	incomingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND %s = $target
		  AND %s = $source
		RETURN coalesce(toString(elementId(src)), '') AS id,
		       coalesce(src.name, 'unknown') AS name,
		       coalesce(src.qualified_name, src.name, '') AS qualified_name,
		       coalesce(toString(src.file), '') AS file,
		       coalesce([label IN labels(src) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	incoming, err := readDrilldownLinks(ctx, tx, incomingQuery, map[string]any{"projectId": projectID, "source": source, "target": target, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: kind, Title: source + " -> " + target, Subtitle: "Outgoing and reverse call view", Outgoing: outgoing, Incoming: incoming}, nil
}

func entityPackageExpr(alias string) string {
	qualified := fmt.Sprintf("coalesce(%s.qualified_name, %s.name, '')", alias, alias)
	return fmt.Sprintf(`CASE
		WHEN %s = '' THEN 'unknown'
		WHEN %s CONTAINS '.(' THEN split(%s, '.(')[0]
		WHEN size(split(%s, '.')) > 1 THEN reduce(path = '', part IN split(%s, '.')[0..size(split(%s, '.'))-1] | path + CASE WHEN path = '' THEN '' ELSE '.' END + part)
		ELSE %s
	END`, qualified, qualified, qualified, qualified, qualified, qualified, qualified)
}

func entityLibraryExpr(packageExpr string) string {
	return fmt.Sprintf(`CASE
		WHEN %s CONTAINS '/' THEN split(%s, '/')[0]
		WHEN %s CONTAINS '.' THEN split(%s, '.')[0]
		ELSE %s
	END`, packageExpr, packageExpr, packageExpr, packageExpr, packageExpr)
}

type drilldownMeta struct {
	Title    string
	Subtitle string
}

func readSingleDrilldownMeta(ctx context.Context, tx neo4j.ManagedTransaction, query string, params map[string]any) (drilldownMeta, error) {
	cursor, err := tx.Run(ctx, query, params)
	if err != nil {
		return drilldownMeta{}, err
	}
	record, err := cursor.Single(ctx)
	if err != nil {
		return drilldownMeta{}, err
	}
	return drilldownMeta{
		Title:    asString(record, "title"),
		Subtitle: asString(record, "node_type"),
	}, nil
}

func readDrilldownLinks(ctx context.Context, tx neo4j.ManagedTransaction, query string, params map[string]any) ([]DrilldownLink, error) {
	cursor, err := tx.Run(ctx, query, params)
	if err != nil {
		return nil, err
	}
	items := make([]DrilldownLink, 0)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, DrilldownLink{
			ID:            asString(record, "id"),
			Name:          asString(record, "name"),
			QualifiedName: asString(record, "qualified_name"),
			File:          asString(record, "file"),
			NodeType:      asString(record, "node_type"),
			Calls:         asInt(record, "calls"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func asString(record *neo4j.Record, key string) string {
	value, _ := record.Get(key)
	switch v := value.(type) {
	case string:
		return v
	case fmt.Stringer:
		return v.String()
	case nil:
		return ""
	default:
		return fmt.Sprintf("%v", v)
	}
}

func asInt(record *neo4j.Record, key string) int {
	value, _ := record.Get(key)
	switch v := value.(type) {
	case int:
		return v
	case int64:
		return int(v)
	case int32:
		return int(v)
	case float64:
		return int(v)
	case nil:
		return 0
	default:
		return 0
	}
}

func propString(props map[string]any, key string) string {
	v, ok := props[key]
	if !ok || v == nil {
		return ""
	}
	return fmt.Sprintf("%v", v)
}

// --- Catalog queries ---

// CatalogTypeCount stores a label and its entity count.
type CatalogTypeCount struct {
	Type  string
	Count int
}

// CatalogEntity stores a single entity row for the catalog table.
type CatalogEntity struct {
	ElementID     string
	Name          string
	QualifiedName string
	File          string
	StartLine     int
	EndLine       int
	Properties    map[string]any
}

// CatalogEntityDetail includes the entity type.
type CatalogEntityDetail struct {
	ElementID     string
	Name          string
	QualifiedName string
	Type          string
	File          string
	StartLine     int
	EndLine       int
	Properties    map[string]any
}

// EntityRelation stores a single relationship row.
type EntityRelation struct {
	Direction           string
	RelationType        string
	TargetElementID     string
	TargetName          string
	TargetQualifiedName string
	TargetType          string
	TargetFile          string
}

// GetCatalogSummary returns per-type entity counts for a project.
func (c *Client) GetCatalogSummary(ctx context.Context, projectID string) ([]CatalogTypeCount, error) {
	summaries, err := c.GetCatalogSummaries(ctx, []string{projectID})
	return summaries[projectID], err
}

// GetCatalogSummaries groups the requested projects in one index-backed read.
func (c *Client) GetCatalogSummaries(ctx context.Context, projectIDs []string) (map[string][]CatalogTypeCount, error) {
	const cypher = `
		MATCH (n:Entity) WHERE n.project_id IN $projectIds
		WITH n.project_id AS project, head([label IN labels(n) WHERE NOT label IN ['Entity', 'Deleted']]) AS kind
		WHERE kind IS NOT NULL
		RETURN project, kind, count(*) AS count
		ORDER BY project, count DESC, kind
	`
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, cypher, map[string]any{"projectIds": projectIDs})
		if err != nil {
			return nil, err
		}
		grouped := make(map[string][]CatalogTypeCount)
		for cursor.Next(ctx) {
			record := cursor.Record()
			id := asString(record, "project")
			grouped[id] = append(grouped[id], CatalogTypeCount{Type: asString(record, "kind"), Count: asInt(record, "count")})
		}
		return grouped, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.(map[string][]CatalogTypeCount), nil
}

// GetCatalogEntities returns a paginated list of entities of a given type.
func (c *Client) GetCatalogEntities(ctx context.Context, projectID, entityType string, page, pageSize int, search string) ([]CatalogEntity, int, error) {
	if !vocabulary.IsCatalogEntityLabel(entityType) {
		return nil, 0, fmt.Errorf("unsupported entity type: %s", entityType)
	}

	// Count query
	countQuery := fmt.Sprintf(`
		MATCH (n:%s)
		WHERE n.project_id = $projectId
		  AND ($search = '' OR toLower(coalesce(n.name, '')) CONTAINS toLower($search)
		       OR toLower(coalesce(n.qualified_name, '')) CONTAINS toLower($search))
		RETURN count(n) AS total
	`, entityType)

	// Data query
	dataQuery := fmt.Sprintf(`
		MATCH (n:%s)
		WHERE n.project_id = $projectId
		  AND ($search = '' OR toLower(coalesce(n.name, '')) CONTAINS toLower($search)
		       OR toLower(coalesce(n.qualified_name, '')) CONTAINS toLower($search))
		RETURN elementId(n) AS element_id,
		       coalesce(n.name, '') AS name,
		       coalesce(n.qualified_name, '') AS qualified_name,
		       coalesce(toString(n.file), '') AS file,
		       coalesce(n.start_line, 0) AS start_line,
		       coalesce(n.end_line, 0) AS end_line,
		       properties(n) AS properties
		ORDER BY n.qualified_name ASC, n.name ASC
		SKIP $skip LIMIT $limit
	`, entityType)

	skip := (page - 1) * pageSize

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		params := map[string]any{
			"projectId": projectID,
			"search":    search,
		}

		// Count
		countCursor, err := tx.Run(ctx, countQuery, params)
		if err != nil {
			return nil, err
		}
		countRecord, err := countCursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		total := asInt(countRecord, "total")

		// Data
		params["skip"] = skip
		params["limit"] = pageSize
		dataCursor, err := tx.Run(ctx, dataQuery, params)
		if err != nil {
			return nil, err
		}

		items := make([]CatalogEntity, 0, pageSize)
		for dataCursor.Next(ctx) {
			record := dataCursor.Record()
			entity := CatalogEntity{
				ElementID:     asString(record, "element_id"),
				Name:          asString(record, "name"),
				QualifiedName: asString(record, "qualified_name"),
				File:          asString(record, "file"),
				StartLine:     asInt(record, "start_line"),
				EndLine:       asInt(record, "end_line"),
			}
			if props, ok := record.Get("properties"); ok {
				if pm, ok := props.(map[string]any); ok {
					// 过滤掉已提升为字段的属性，只保留额外属性
					extra := make(map[string]any, len(pm))
					for k, v := range pm {
						switch k {
						case "name", "qualified_name", "file", "start_line", "end_line", "project_id", "id":
							continue
						default:
							extra[k] = v
						}
					}
					if len(extra) > 0 {
						entity.Properties = extra
					}
				}
			}
			items = append(items, entity)
		}
		if err := dataCursor.Err(); err != nil {
			return nil, err
		}

		return &catalogResult{items: items, total: total}, nil
	})
	if err != nil {
		return nil, 0, err
	}
	cr := result.(*catalogResult)
	return cr.items, cr.total, nil
}

type catalogResult struct {
	items []CatalogEntity
	total int
}

// GetEntityRelations returns an entity and all its relationships.
func (c *Client) GetEntityRelations(ctx context.Context, projectID, elementID string, limit int) (*CatalogEntityDetail, []EntityRelation, error) {
	if limit <= 0 {
		limit = 100
	}

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// Fetch entity
		entityQuery := `
			MATCH (n)
			WHERE n.project_id = $projectId AND elementId(n) = $elementId
			RETURN n, elementId(n) AS eid, labels(n) AS labels
		`
		entityCursor, err := tx.Run(ctx, entityQuery, map[string]any{
			"projectId": projectID,
			"elementId": elementID,
		})
		if err != nil {
			return nil, err
		}
		entityRecord, err := entityCursor.Single(ctx)
		if err != nil {
			return nil, fmt.Errorf("entity not found: %w", err)
		}

		nodeVal, _ := entityRecord.Get("n")
		node, ok := nodeVal.(neo4j.Node)
		if !ok {
			return nil, fmt.Errorf("unexpected node type")
		}

		// Determine type label
		labelsVal, _ := entityRecord.Get("labels")
		nodeType := "Entity"
		if labels, ok := labelsVal.([]any); ok {
			for _, l := range labels {
				if s, ok := l.(string); ok && s != "Entity" {
					nodeType = s
					break
				}
			}
		}

		props := make(map[string]any, len(node.Props))
		for k, v := range node.Props {
			props[k] = v
		}

		entity := CatalogEntityDetail{
			ElementID:     asString(entityRecord, "eid"),
			Name:          propString(node.Props, "name"),
			QualifiedName: propString(node.Props, "qualified_name"),
			Type:          nodeType,
			File:          propString(node.Props, "file"),
		}
		if sl, ok := node.Props["start_line"]; ok {
			if v, ok := sl.(int64); ok {
				entity.StartLine = int(v)
			}
		}
		if el, ok := node.Props["end_line"]; ok {
			if v, ok := el.(int64); ok {
				entity.EndLine = int(v)
			}
		}
		// Extra properties
		extra := make(map[string]any)
		for k, v := range node.Props {
			switch k {
			case "name", "qualified_name", "file", "start_line", "end_line", "project_id", "id":
				continue
			default:
				extra[k] = v
			}
		}
		if len(extra) > 0 {
			entity.Properties = extra
		}

		// Fetch relations
		relQuery := `
			MATCH (n)
			WHERE n.project_id = $projectId AND elementId(n) = $elementId
			CALL {
				WITH n
				MATCH (n)-[r]->(m)
				WHERE m.project_id = $projectId
				RETURN 'outgoing' AS direction, type(r) AS relation_type,
				       elementId(m) AS target_eid,
				       coalesce(m.name, '') AS target_name,
				       coalesce(m.qualified_name, '') AS target_qname,
				       coalesce([label IN labels(m) WHERE label <> 'Entity'][0], 'Entity') AS target_type,
				       coalesce(toString(m.file), '') AS target_file
				UNION ALL
				WITH n
				MATCH (n)<-[r]-(m)
				WHERE m.project_id = $projectId
				RETURN 'incoming' AS direction, type(r) AS relation_type,
				       elementId(m) AS target_eid,
				       coalesce(m.name, '') AS target_name,
				       coalesce(m.qualified_name, '') AS target_qname,
				       coalesce([label IN labels(m) WHERE label <> 'Entity'][0], 'Entity') AS target_type,
				       coalesce(toString(m.file), '') AS target_file
			}
			RETURN direction, relation_type, target_eid, target_name, target_qname, target_type, target_file
			ORDER BY direction, relation_type, target_qname
			LIMIT $limit
		`
		relCursor, err := tx.Run(ctx, relQuery, map[string]any{
			"projectId": projectID,
			"elementId": elementID,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}

		var relations []EntityRelation
		for relCursor.Next(ctx) {
			rec := relCursor.Record()
			relations = append(relations, EntityRelation{
				Direction:           asString(rec, "direction"),
				RelationType:        asString(rec, "relation_type"),
				TargetElementID:     asString(rec, "target_eid"),
				TargetName:          asString(rec, "target_name"),
				TargetQualifiedName: asString(rec, "target_qname"),
				TargetType:          asString(rec, "target_type"),
				TargetFile:          asString(rec, "target_file"),
			})
		}
		if err := relCursor.Err(); err != nil {
			return nil, err
		}

		return &entityRelResult{entity: &entity, relations: relations}, nil
	})
	if err != nil {
		return nil, nil, err
	}
	er := result.(*entityRelResult)
	return er.entity, er.relations, nil
}

type entityRelResult struct {
	entity    *CatalogEntityDetail
	relations []EntityRelation
}

// cypherWritePattern matches Cypher keywords that modify data.
var cypherWriteKeywords = []string{
	"CREATE", "DELETE", "DETACH", "SET", "REMOVE", "MERGE", "DROP",
	"CALL {", "FOREACH",
}

// ValidateReadOnlyCypher checks that a Cypher query contains no write operations.
func ValidateReadOnlyCypher(cypher string) error {
	upper := strings.ToUpper(cypher)
	for _, kw := range cypherWriteKeywords {
		if strings.Contains(upper, kw) {
			return fmt.Errorf("write operation %q is not allowed; only read queries are permitted", kw)
		}
	}
	return nil
}

// CypherQueryResult holds the result of a generic Cypher query.
type CypherQueryResult struct {
	Columns   []string `json:"columns"`
	Rows      [][]any  `json:"rows"`
	TotalRows int      `json:"total_rows"`
}

// GetSubgraphByEntityIDs returns nodes and edges for a set of entity IDs.
// It fetches the nodes by their element IDs and all edges between them.
func (c *Client) GetSubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*GraphData, error) {
	if len(entityIDs) == 0 {
		return &GraphData{}, nil
	}

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// Fetch nodes by element ID
		nodeCypher := `
			MATCH (n)
			WHERE n.project_id = $projectId
			  AND elementId(n) IN $entityIds
			RETURN elementId(n) AS id, labels(n) AS labels, n.name AS name, properties(n) AS props
		`
		cursor, err := tx.Run(ctx, nodeCypher, map[string]any{
			"projectId": projectID,
			"entityIds": entityIDs,
		})
		if err != nil {
			return nil, fmt.Errorf("subgraph node query failed: %w", err)
		}

		var nodes []Node
		idSet := make(map[string]bool)
		for cursor.Next(ctx) {
			rec := cursor.Record()
			id, _ := rec.Get("id")
			labels, _ := rec.Get("labels")
			name, _ := rec.Get("name")
			props, _ := rec.Get("props")

			idStr := fmt.Sprintf("%v", id)
			idSet[idStr] = true

			nodeType := ""
			if lbls, ok := labels.([]any); ok && len(lbls) > 0 {
				// Pick first non-"Entity" label
				for _, l := range lbls {
					s := fmt.Sprintf("%v", l)
					if s != "Entity" && s != "" {
						nodeType = s
						break
					}
				}
				if nodeType == "" {
					nodeType = fmt.Sprintf("%v", lbls[0])
				}
			}

			propMap := make(map[string]any)
			if pm, ok := props.(map[string]any); ok {
				for k, v := range pm {
					propMap[k] = v
				}
			}

			nameStr := ""
			if name != nil {
				nameStr = fmt.Sprintf("%v", name)
			}

			nodes = append(nodes, Node{
				ID:         idStr,
				Type:       nodeType,
				Name:       nameStr,
				Properties: propMap,
			})
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}

		// Fetch edges between these nodes
		edgeCypher := `
			MATCH (a)-[r]->(b)
			WHERE a.project_id = $projectId
			  AND elementId(a) IN $entityIds
			  AND elementId(b) IN $entityIds
			RETURN elementId(a) AS src, elementId(b) AS tgt, type(r) AS relType
		`
		cursor2, err := tx.Run(ctx, edgeCypher, map[string]any{
			"projectId": projectID,
			"entityIds": entityIDs,
		})
		if err != nil {
			return nil, fmt.Errorf("subgraph edge query failed: %w", err)
		}

		var edges []Edge
		for cursor2.Next(ctx) {
			rec := cursor2.Record()
			src, _ := rec.Get("src")
			tgt, _ := rec.Get("tgt")
			relType, _ := rec.Get("relType")
			edges = append(edges, Edge{
				Source: fmt.Sprintf("%v", src),
				Target: fmt.Sprintf("%v", tgt),
				Type:   fmt.Sprintf("%v", relType),
			})
		}
		if err := cursor2.Err(); err != nil {
			return nil, err
		}

		return &GraphData{Nodes: nodes, Edges: edges}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*GraphData), nil
}

// GetSubgraphByNames returns nodes and edges for entities matched by name.
// It looks up nodes by qualified_name or name, then fetches edges between them.
func (c *Client) GetSubgraphByNames(ctx context.Context, projectID string, names []string) (*GraphData, error) {
	if len(names) == 0 {
		return &GraphData{}, nil
	}

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		nodeCypher := `
			MATCH (n)
			WHERE n.project_id = $projectId
			  AND (n.name IN $names OR n.qualified_name IN $names)
			RETURN elementId(n) AS id, labels(n) AS labels, n.name AS name, properties(n) AS props
			LIMIT 50
		`
		cursor, err := tx.Run(ctx, nodeCypher, map[string]any{
			"projectId": projectID,
			"names":     names,
		})
		if err != nil {
			return nil, fmt.Errorf("subgraph name query failed: %w", err)
		}

		var nodes []Node
		var elementIDs []string
		for cursor.Next(ctx) {
			rec := cursor.Record()
			id, _ := rec.Get("id")
			labels, _ := rec.Get("labels")
			name, _ := rec.Get("name")
			props, _ := rec.Get("props")

			idStr := fmt.Sprintf("%v", id)
			elementIDs = append(elementIDs, idStr)

			nodeType := ""
			if lbls, ok := labels.([]any); ok {
				for _, l := range lbls {
					s := fmt.Sprintf("%v", l)
					if s != "Entity" && s != "" {
						nodeType = s
						break
					}
				}
			}

			propMap := make(map[string]any)
			if pm, ok := props.(map[string]any); ok {
				for k, v := range pm {
					propMap[k] = v
				}
			}

			nameStr := ""
			if name != nil {
				nameStr = fmt.Sprintf("%v", name)
			}

			nodes = append(nodes, Node{
				ID:         idStr,
				Type:       nodeType,
				Name:       nameStr,
				Properties: propMap,
			})
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}

		if len(elementIDs) < 2 {
			return &GraphData{Nodes: nodes}, nil
		}

		edgeCypher := `
			MATCH (a)-[r]->(b)
			WHERE a.project_id = $projectId
			  AND elementId(a) IN $entityIds
			  AND elementId(b) IN $entityIds
			RETURN elementId(a) AS src, elementId(b) AS tgt, type(r) AS relType
		`
		cursor2, err := tx.Run(ctx, edgeCypher, map[string]any{
			"projectId": projectID,
			"entityIds": elementIDs,
		})
		if err != nil {
			return nil, fmt.Errorf("subgraph edge query failed: %w", err)
		}

		var edges []Edge
		for cursor2.Next(ctx) {
			rec := cursor2.Record()
			src, _ := rec.Get("src")
			tgt, _ := rec.Get("tgt")
			relType, _ := rec.Get("relType")
			edges = append(edges, Edge{
				Source: fmt.Sprintf("%v", src),
				Target: fmt.Sprintf("%v", tgt),
				Type:   fmt.Sprintf("%v", relType),
			})
		}
		if err := cursor2.Err(); err != nil {
			return nil, err
		}

		return &GraphData{Nodes: nodes, Edges: edges}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*GraphData), nil
}

// ExecuteCypherQuery runs a read-only Cypher query scoped to a project.
// The query must reference $projectId. Results are limited to maxRows.
func (c *Client) ExecuteCypherQuery(ctx context.Context, projectID, cypher string, maxRows int) (*CypherQueryResult, error) {
	if err := ValidateReadOnlyCypher(cypher); err != nil {
		return nil, err
	}
	if maxRows <= 0 || maxRows > 200 {
		maxRows = 200
	}

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, cypher, map[string]any{
			"projectId": projectID,
		})
		if err != nil {
			return nil, fmt.Errorf("cypher execution error: %w", err)
		}

		columns, _ := cursor.Keys()
		var rows [][]any
		for cursor.Next(ctx) && len(rows) < maxRows {
			record := cursor.Record()
			row := make([]any, len(columns))
			for i, col := range columns {
				val, _ := record.Get(col)
				row[i] = serializeCypherValue(val)
			}
			rows = append(rows, row)
		}
		if err := cursor.Err(); err != nil {
			return nil, fmt.Errorf("cypher result error: %w", err)
		}

		return &CypherQueryResult{
			Columns:   columns,
			Rows:      rows,
			TotalRows: len(rows),
		}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*CypherQueryResult), nil
}

// serializeCypherValue converts Neo4j driver types to JSON-safe values.
func serializeCypherValue(val any) any {
	if val == nil {
		return nil
	}
	switch v := val.(type) {
	case neo4j.Node:
		// _labels + _elementId tag the node so QA panels can build a graph node whose id
		// lives in the same elementId space as GetSubgraphByEntityIDs / cypher relationship
		// start/end ids (enabling subgraph edge enrichment over cypher-returned nodes). The
		// node's domain props (incl. its own `id`) are preserved alongside for the table.
		m := map[string]any{
			"_labels":    v.Labels,
			"_elementId": v.ElementId,
		}
		for k, pv := range v.Props {
			m[k] = pv
		}
		return m
	case neo4j.Relationship:
		// Carry the start/end node element ids so a cypher row that returns a relationship
		// object reconstructs into a graph edge (source/target/type). Dropping these was the
		// reason cypher queries returning relationships produced edges=null.
		return map[string]any{
			"_type":           v.Type,
			"_elementId":      v.ElementId,
			"_startElementId": v.StartElementId,
			"_endElementId":   v.EndElementId,
			"_props":          v.Props,
		}
	case neo4j.Path:
		return fmt.Sprintf("Path(%d nodes)", len(v.Nodes))
	case []any:
		out := make([]any, len(v))
		for i, item := range v {
			out[i] = serializeCypherValue(item)
		}
		return out
	default:
		return v
	}
}

// FileGraphNode represents a node in a file-scoped graph.
type FileGraphNode struct {
	ID            string `json:"id"`
	StableID      string `json:"stable_id,omitempty"`
	Name          string `json:"name"`
	QualifiedName string `json:"qualified_name"`
	Type          string `json:"type"`
	File          string `json:"file"`
	StartLine     int    `json:"start_line"`
	EndLine       int    `json:"end_line"`
	Internal      bool   `json:"internal"`
}

// FileGraphEdge represents an edge in a file-scoped graph.
type FileGraphEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Type   string `json:"type"`
}

// FileGraphResult holds the complete file-scoped graph.
type FileGraphResult struct {
	Nodes         []FileGraphNode `json:"nodes"`
	Edges         []FileGraphEdge `json:"edges"`
	FilePath      string          `json:"file_path"`
	InternalCount int             `json:"internal_count"`
	ExternalCount int             `json:"external_count"`
	Truncated     bool            `json:"truncated"`
}

// GetFileGraph returns entities and relationships centered on a specific file.
// Internal entities (belonging to the file) are returned in full.
// External entities (one-hop neighbors in other files) are limited to maxExternal.
func (c *Client) GetFileGraph(ctx context.Context, projectID, filePath string, maxExternal int) (*FileGraphResult, error) {
	if maxExternal <= 0 {
		maxExternal = 200
	}

	// Normalize the file path for matching: support both exact and suffix match.
	// File tree uses relative paths (e.g. "src/cmd/main.go"),
	// but Neo4j may store absolute paths (e.g. "/root/sdk/gotip/src/cmd/main.go").
	// We use ENDS WITH '/' + relativePath to handle this.
	filePathSuffix := "/" + strings.TrimLeft(filePath, "/")

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		params := map[string]any{
			"projectId":      projectID,
			"filePath":       filePath,
			"filePathSuffix": filePathSuffix,
			"maxExternal":    maxExternal,
		}

		// fileMatch: matches both exact path and suffix.
		// The normalized file expression strips ":line:col" suffixes.
		const fileMatchExpr = `(
			(CASE WHEN toString(n.file) CONTAINS ':' THEN split(toString(n.file), ':')[0] ELSE toString(n.file) END) = $filePath
			OR (CASE WHEN toString(n.file) CONTAINS ':' THEN split(toString(n.file), ':')[0] ELSE toString(n.file) END) ENDS WITH $filePathSuffix
		)`

		// Step 1: Get all internal nodes (entities in the target file)
		internalQuery := `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId
			  AND ` + fileMatchExpr + `
			RETURN elementId(n) AS eid,
			       coalesce(n.id, '') AS stable_id,
			       coalesce(n.name, '') AS name,
			       coalesce(n.qualified_name, '') AS qualified_name,
			       [l IN labels(n) WHERE l <> 'Entity'][0] AS type,
			       coalesce(n.file, '') AS file,
			       coalesce(n.start_line, 0) AS start_line,
			       coalesce(n.end_line, 0) AS end_line
		`
		internalCursor, err := tx.Run(ctx, internalQuery, params)
		if err != nil {
			return nil, fmt.Errorf("internal nodes query: %w", err)
		}

		nodeMap := make(map[string]*FileGraphNode)
		var nodes []FileGraphNode
		internalIDs := make(map[string]bool)

		for internalCursor.Next(ctx) {
			rec := internalCursor.Record()
			eid, _ := rec.Get("eid")
			stableID, _ := rec.Get("stable_id")
			name, _ := rec.Get("name")
			qname, _ := rec.Get("qualified_name")
			ntype, _ := rec.Get("type")
			file, _ := rec.Get("file")
			sl, _ := rec.Get("start_line")
			el, _ := rec.Get("end_line")

			id := fmt.Sprintf("%v", eid)
			node := FileGraphNode{
				ID:            id,
				StableID:      fmt.Sprintf("%v", stableID),
				Name:          fmt.Sprintf("%v", name),
				QualifiedName: fmt.Sprintf("%v", qname),
				Type:          fmt.Sprintf("%v", ntype),
				File:          fmt.Sprintf("%v", file),
				StartLine:     toInt(sl),
				EndLine:       toInt(el),
				Internal:      true,
			}
			nodes = append(nodes, node)
			nodeMap[id] = &nodes[len(nodes)-1]
			internalIDs[id] = true
		}

		// fileMatchA / fileMatchB: match for variables named a and b
		fileMatchA := `(
			(CASE WHEN toString(a.file) CONTAINS ':' THEN split(toString(a.file), ':')[0] ELSE toString(a.file) END) = $filePath
			OR (CASE WHEN toString(a.file) CONTAINS ':' THEN split(toString(a.file), ':')[0] ELSE toString(a.file) END) ENDS WITH $filePathSuffix
		)`
		fileMatchB := `(
			(CASE WHEN toString(b.file) CONTAINS ':' THEN split(toString(b.file), ':')[0] ELSE toString(b.file) END) = $filePath
			OR (CASE WHEN toString(b.file) CONTAINS ':' THEN split(toString(b.file), ':')[0] ELSE toString(b.file) END) ENDS WITH $filePathSuffix
		)`
		fileNotMatchB := `NOT ` + fileMatchB
		fileNotMatchA := `NOT ` + fileMatchA

		// Step 2: Get internal edges (relationships between internal nodes)
		internalEdgeQuery := `
			MATCH (a:Entity)-[r]->(b:Entity)
			WHERE a.project_id = $projectId
			  AND b.project_id = $projectId
			  AND ` + fileMatchA + `
			  AND ` + fileMatchB + `
			RETURN elementId(a) AS src, elementId(b) AS tgt, type(r) AS rel_type
		`
		edgeCursor, err := tx.Run(ctx, internalEdgeQuery, params)
		if err != nil {
			return nil, fmt.Errorf("internal edges query: %w", err)
		}

		var edges []FileGraphEdge
		for edgeCursor.Next(ctx) {
			rec := edgeCursor.Record()
			src, _ := rec.Get("src")
			tgt, _ := rec.Get("tgt")
			rel, _ := rec.Get("rel_type")
			edges = append(edges, FileGraphEdge{
				Source: fmt.Sprintf("%v", src),
				Target: fmt.Sprintf("%v", tgt),
				Type:   fmt.Sprintf("%v", rel),
			})
		}

		// Step 3: Get external one-hop relationships (outgoing from internal nodes)
		externalOutQuery := `
			MATCH (a:Entity)-[r]->(b:Entity)
			WHERE a.project_id = $projectId
			  AND b.project_id = $projectId
			  AND ` + fileMatchA + `
			  AND ` + fileNotMatchB + `
			WITH b, r, a
			LIMIT $maxExternal
			RETURN elementId(a) AS src, elementId(b) AS tgt, type(r) AS rel_type,
			       coalesce(b.id, '') AS stable_id,
			       coalesce(b.name, '') AS name,
			       coalesce(b.qualified_name, '') AS qualified_name,
			       [l IN labels(b) WHERE l <> 'Entity'][0] AS type,
			       coalesce(b.file, '') AS file,
			       coalesce(b.start_line, 0) AS start_line,
			       coalesce(b.end_line, 0) AS end_line
		`
		extOutCursor, err := tx.Run(ctx, externalOutQuery, params)
		if err != nil {
			return nil, fmt.Errorf("external outgoing query: %w", err)
		}

		externalCount := 0
		for extOutCursor.Next(ctx) {
			rec := extOutCursor.Record()
			tgtID := fmt.Sprintf("%v", mustGet(rec, "tgt"))
			if _, exists := nodeMap[tgtID]; !exists {
				name, _ := rec.Get("name")
				stableID, _ := rec.Get("stable_id")
				qname, _ := rec.Get("qualified_name")
				ntype, _ := rec.Get("type")
				file, _ := rec.Get("file")
				sl, _ := rec.Get("start_line")
				el, _ := rec.Get("end_line")
				node := FileGraphNode{
					ID:            tgtID,
					StableID:      fmt.Sprintf("%v", stableID),
					Name:          fmt.Sprintf("%v", name),
					QualifiedName: fmt.Sprintf("%v", qname),
					Type:          fmt.Sprintf("%v", ntype),
					File:          fmt.Sprintf("%v", file),
					StartLine:     toInt(sl),
					EndLine:       toInt(el),
					Internal:      false,
				}
				nodes = append(nodes, node)
				nodeMap[tgtID] = &nodes[len(nodes)-1]
				externalCount++
			}
			src, _ := rec.Get("src")
			rel, _ := rec.Get("rel_type")
			edges = append(edges, FileGraphEdge{
				Source: fmt.Sprintf("%v", src),
				Target: tgtID,
				Type:   fmt.Sprintf("%v", rel),
			})
		}

		// Step 4: Get external one-hop relationships (incoming to internal nodes)
		externalInQuery := `
			MATCH (a:Entity)-[r]->(b:Entity)
			WHERE a.project_id = $projectId
			  AND b.project_id = $projectId
			  AND ` + fileMatchB + `
			  AND ` + fileNotMatchA + `
			WITH a, r, b
			LIMIT $maxExternal
			RETURN elementId(a) AS src, elementId(b) AS tgt, type(r) AS rel_type,
			       coalesce(a.id, '') AS stable_id,
			       coalesce(a.name, '') AS name,
			       coalesce(a.qualified_name, '') AS qualified_name,
			       [l IN labels(a) WHERE l <> 'Entity'][0] AS type,
			       coalesce(a.file, '') AS file,
			       coalesce(a.start_line, 0) AS start_line,
			       coalesce(a.end_line, 0) AS end_line
		`
		extInCursor, err := tx.Run(ctx, externalInQuery, params)
		if err != nil {
			return nil, fmt.Errorf("external incoming query: %w", err)
		}

		for extInCursor.Next(ctx) {
			rec := extInCursor.Record()
			srcID := fmt.Sprintf("%v", mustGet(rec, "src"))
			if _, exists := nodeMap[srcID]; !exists {
				name, _ := rec.Get("name")
				stableID, _ := rec.Get("stable_id")
				qname, _ := rec.Get("qualified_name")
				ntype, _ := rec.Get("type")
				file, _ := rec.Get("file")
				sl, _ := rec.Get("start_line")
				el, _ := rec.Get("end_line")
				node := FileGraphNode{
					ID:            srcID,
					StableID:      fmt.Sprintf("%v", stableID),
					Name:          fmt.Sprintf("%v", name),
					QualifiedName: fmt.Sprintf("%v", qname),
					Type:          fmt.Sprintf("%v", ntype),
					File:          fmt.Sprintf("%v", file),
					StartLine:     toInt(sl),
					EndLine:       toInt(el),
					Internal:      false,
				}
				nodes = append(nodes, node)
				nodeMap[srcID] = &nodes[len(nodes)-1]
				externalCount++
			}
			tgt, _ := rec.Get("tgt")
			rel, _ := rec.Get("rel_type")
			edges = append(edges, FileGraphEdge{
				Source: srcID,
				Target: fmt.Sprintf("%v", tgt),
				Type:   fmt.Sprintf("%v", rel),
			})
		}

		return &FileGraphResult{
			Nodes:         nodes,
			Edges:         edges,
			FilePath:      filePath,
			InternalCount: len(internalIDs),
			ExternalCount: externalCount,
			Truncated:     externalCount >= maxExternal,
		}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*FileGraphResult), nil
}

func mustGet(rec *neo4j.Record, key string) any {
	v, _ := rec.Get(key)
	return v
}

func toInt(v any) int {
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

// GetGraphSchema returns a textual description of the graph schema for a project.
func (c *Client) GetGraphSchema(ctx context.Context, projectID string) (string, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// Get node label counts
		labelQuery := `
			MATCH (n:Entity) WHERE n.project_id = $projectId
			RETURN labels(n) AS labels, count(*) AS cnt
			ORDER BY cnt DESC LIMIT 20
		`
		labelResult, err := tx.Run(ctx, labelQuery, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}

		var sb strings.Builder
		sb.WriteString("## 节点类型\n")
		for labelResult.Next(ctx) {
			record := labelResult.Record()
			labels, _ := record.Get("labels")
			cnt, _ := record.Get("cnt")
			fmt.Fprintf(&sb, "- %v: %v 个\n", labels, cnt)
		}

		// Get relationship type counts
		relQuery := `
			MATCH (s:Entity)-[r]->(t:Entity) WHERE s.project_id = $projectId
			RETURN labels(s)[1] AS src, type(r) AS rel, labels(t)[1] AS tgt, count(*) AS cnt
			ORDER BY cnt DESC LIMIT 20
		`
		relResult, err := tx.Run(ctx, relQuery, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}

		sb.WriteString("\n## 关系类型\n")
		for relResult.Next(ctx) {
			record := relResult.Record()
			src, _ := record.Get("src")
			rel, _ := record.Get("rel")
			tgt, _ := record.Get("tgt")
			cnt, _ := record.Get("cnt")
			fmt.Fprintf(&sb, "- (%v)-[%v]->(%v): %v 条\n", src, rel, tgt, cnt)
		}

		sb.WriteString("\n## 常用属性\n")
		sb.WriteString("所有节点都有以下属性：\n")
		sb.WriteString("- project_id (string): 项目ID（所有查询的 WHERE 条件必须包含）\n")
		sb.WriteString("- name (string): 实体短名称，如 \"HandleRequest\"\n")
		sb.WriteString("- qualified_name (string): 完整限定名，如 \"github.com/foo/bar/pkg/api.HandleRequest\"\n")
		sb.WriteString("- file (string): 源文件相对路径，如 \"pkg/api/handler.go\"\n")
		sb.WriteString("- start_line (int): 代码起始行号\n")
		sb.WriteString("- end_line (int): 代码结束行号\n")
		sb.WriteString("- kind (string): 实体类型，值为 Package/Function/Method/Struct/Interface/Field\n")
		sb.WriteString("\n函数和方法额外属性：\n")
		sb.WriteString("- signature (string): 函数签名，如 \"func HandleRequest(w http.ResponseWriter, r *http.Request)\"\n")
		sb.WriteString("- package (string): 所属包路径\n")
		sb.WriteString("- exported (bool): 是否为导出（首字母大写）\n")
		sb.WriteString("- complexity (int): 圈复杂度（仅函数有）\n")

		sb.WriteString("\n## 查询示例\n")
		sb.WriteString("查询所有包：\n")
		sb.WriteString("  MATCH (p:Package) WHERE p.project_id = $projectId RETURN p.name, p.qualified_name ORDER BY p.name\n\n")
		sb.WriteString("查询某包下的函数：\n")
		sb.WriteString("  MATCH (p:Package)-[:CONTAINS]->(f:Function) WHERE p.project_id = $projectId AND p.name = '包名' RETURN f.name, f.signature\n\n")
		sb.WriteString("查询函数调用关系：\n")
		sb.WriteString("  MATCH (a:Function)-[:CALLS]->(b:Function) WHERE a.project_id = $projectId AND a.name = '函数名' RETURN b.name, b.file\n\n")
		sb.WriteString("查询接口实现：\n")
		sb.WriteString("  MATCH (t:Struct)-[:IMPLEMENTS]->(i:Interface) WHERE i.project_id = $projectId AND i.name = '接口名' RETURN t.name, t.file\n\n")
		sb.WriteString("按名字模糊搜索：\n")
		sb.WriteString("  MATCH (n:Entity) WHERE n.project_id = $projectId AND n.name CONTAINS '关键词' RETURN n.name, n.kind, n.file LIMIT 20\n")

		return sb.String(), nil
	})
	if err != nil {
		return "", err
	}
	return result.(string), nil
}

// PackageGraphData holds the result of a package-level graph query.
type PackageGraphData struct {
	Packages []PackageNodeData
	Edges    []PackageEdgeData
}

// PackageNodeData represents a package node with entity counts.
type PackageNodeData struct {
	ID             string
	Name           string
	QualifiedName  string
	EntityCount    int
	StructCount    int
	InterfaceCount int
	FunctionCount  int
	MethodCount    int
}

// PackageEdgeData represents an aggregated inter-package call edge.
type PackageEdgeData struct {
	Source    string
	Target    string
	CallCount int
}

// GetPackageGraph retrieves all packages and inter-package call relationships for a project.
func (c *Client) GetPackageGraph(ctx context.Context, projectID string) (*PackageGraphData, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// 1. Get all Package nodes with entity counts by type.
		packagesQuery := `
			MATCH (p:Package)
			WHERE p.project_id = $projectId
			OPTIONAL MATCH (p)-[:CONTAINS|DEFINES]->(e)
			WITH p, elementId(p) AS eid,
				count(e) AS entityCount,
				count(CASE WHEN 'Struct' IN labels(e) THEN 1 END) AS structCount,
				count(CASE WHEN 'Interface' IN labels(e) THEN 1 END) AS ifaceCount,
				count(CASE WHEN 'Function' IN labels(e) THEN 1 END) AS funcCount,
				count(CASE WHEN 'Method' IN labels(e) THEN 1 END) AS methodCount
			RETURN eid, p.name AS name, p.qualified_name AS qualifiedName,
				entityCount, structCount, ifaceCount, funcCount, methodCount
		`
		packagesResult, err := tx.Run(ctx, packagesQuery, map[string]any{
			"projectId": projectID,
		})
		if err != nil {
			return nil, fmt.Errorf("package graph: packages query failed: %w", err)
		}

		packages := make([]PackageNodeData, 0)
		for packagesResult.Next(ctx) {
			record := packagesResult.Record()
			eid, _ := record.Get("eid")
			name, _ := record.Get("name")
			qn, _ := record.Get("qualifiedName")
			entityCount, _ := record.Get("entityCount")
			structCount, _ := record.Get("structCount")
			ifaceCount, _ := record.Get("ifaceCount")
			funcCount, _ := record.Get("funcCount")
			methodCount, _ := record.Get("methodCount")

			packages = append(packages, PackageNodeData{
				ID:             fmt.Sprintf("%v", eid),
				Name:           fmt.Sprintf("%v", name),
				QualifiedName:  fmt.Sprintf("%v", qn),
				EntityCount:    toInt(entityCount),
				StructCount:    toInt(structCount),
				InterfaceCount: toInt(ifaceCount),
				FunctionCount:  toInt(funcCount),
				MethodCount:    toInt(methodCount),
			})
		}
		if err := packagesResult.Err(); err != nil {
			return nil, fmt.Errorf("package graph: packages iteration failed: %w", err)
		}

		// 2. Get inter-package call edges (aggregated by source/target package pair).
		edgesQuery := `
			MATCH (srcPkg:Package)-[:CONTAINS|DEFINES]->(caller)-[:CALLS]->(callee)<-[:CONTAINS|DEFINES]-(tgtPkg:Package)
			WHERE srcPkg.project_id = $projectId
				AND tgtPkg.project_id = $projectId
				AND elementId(srcPkg) <> elementId(tgtPkg)
			RETURN elementId(srcPkg) AS source, elementId(tgtPkg) AS target, count(*) AS callCount
		`
		edgesResult, err := tx.Run(ctx, edgesQuery, map[string]any{
			"projectId": projectID,
		})
		if err != nil {
			return nil, fmt.Errorf("package graph: edges query failed: %w", err)
		}

		edges := make([]PackageEdgeData, 0)
		for edgesResult.Next(ctx) {
			record := edgesResult.Record()
			source, _ := record.Get("source")
			target, _ := record.Get("target")
			callCount, _ := record.Get("callCount")

			edges = append(edges, PackageEdgeData{
				Source:    fmt.Sprintf("%v", source),
				Target:    fmt.Sprintf("%v", target),
				CallCount: toInt(callCount),
			})
		}
		if err := edgesResult.Err(); err != nil {
			return nil, fmt.Errorf("package graph: edges iteration failed: %w", err)
		}

		return &PackageGraphData{
			Packages: packages,
			Edges:    edges,
		}, nil
	})

	if err != nil {
		return nil, err
	}

	return result.(*PackageGraphData), nil
}

// PackageStructureData holds the result of a package internal structure query.
type PackageStructureData struct {
	PackageName string
	Entities    []PackageEntityNodeData
	Edges       []PackageInternalEdgeData
}

// PackageEntityNodeData represents an entity within a package.
type PackageEntityNodeData struct {
	ID          string
	Name        string
	Type        string
	MethodCount int
	InCalls     int
	OutCalls    int
}

// PackageInternalEdgeData represents an internal relationship within a package.
type PackageInternalEdgeData struct {
	Source string
	Target string
	Type   string
	Count  int
}

// GetPackageStructure retrieves entities and internal relationships for a specific package.
func (c *Client) GetPackageStructure(ctx context.Context, projectID string, packageName string) (*PackageStructureData, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// 1. Find entities in the package, count methods and in/out calls.
		entitiesQuery := `
				MATCH (p:Package)-[:CONTAINS|DEFINES]->(e)
				WHERE p.project_id = $projectId
					AND (p.qualified_name = $packageName OR p.name = $packageName)
			WITH e, elementId(e) AS eid,
				[l IN labels(e) WHERE l <> 'Entity'][0] AS entityType
			OPTIONAL MATCH (e)-[:DEFINES|CONTAINS]->(m:Method)
			WITH e, eid, entityType, count(DISTINCT m) AS methodCount
			OPTIONAL MATCH (inCaller)-[:CALLS]->(e)
			WITH e, eid, entityType, methodCount, count(DISTINCT inCaller) AS inCalls
			OPTIONAL MATCH (e)-[:CALLS]->(outCallee)
			RETURN eid, e.name AS name, entityType,
				methodCount, inCalls, count(DISTINCT outCallee) AS outCalls
		`
		entitiesResult, err := tx.Run(ctx, entitiesQuery, map[string]any{
			"projectId":   projectID,
			"packageName": packageName,
		})
		if err != nil {
			return nil, fmt.Errorf("package structure: entities query failed: %w", err)
		}

		entities := make([]PackageEntityNodeData, 0)
		for entitiesResult.Next(ctx) {
			record := entitiesResult.Record()
			eid, _ := record.Get("eid")
			name, _ := record.Get("name")
			entityType, _ := record.Get("entityType")
			methodCount, _ := record.Get("methodCount")
			inCalls, _ := record.Get("inCalls")
			outCalls, _ := record.Get("outCalls")

			typeStr := ""
			if entityType != nil {
				typeStr = fmt.Sprintf("%v", entityType)
			}

			entities = append(entities, PackageEntityNodeData{
				ID:          fmt.Sprintf("%v", eid),
				Name:        fmt.Sprintf("%v", name),
				Type:        typeStr,
				MethodCount: toInt(methodCount),
				InCalls:     toInt(inCalls),
				OutCalls:    toInt(outCalls),
			})
		}
		if err := entitiesResult.Err(); err != nil {
			return nil, fmt.Errorf("package structure: entities iteration failed: %w", err)
		}

		// 2. Get internal edges (relationships between entities within this package).
		edgesQuery := `
			MATCH (p:Package)-[:CONTAINS|DEFINES]->(a)-[r]->(b)<-[:CONTAINS|DEFINES]-(p)
			WHERE p.project_id = $projectId
				AND (p.qualified_name = $packageName OR p.name = $packageName)
			RETURN elementId(a) AS source, elementId(b) AS target,
				type(r) AS relType, count(*) AS cnt
		`
		edgesResult, err := tx.Run(ctx, edgesQuery, map[string]any{
			"projectId":   projectID,
			"packageName": packageName,
		})
		if err != nil {
			return nil, fmt.Errorf("package structure: edges query failed: %w", err)
		}

		edges := make([]PackageInternalEdgeData, 0)
		for edgesResult.Next(ctx) {
			record := edgesResult.Record()
			source, _ := record.Get("source")
			target, _ := record.Get("target")
			relType, _ := record.Get("relType")
			cnt, _ := record.Get("cnt")

			edges = append(edges, PackageInternalEdgeData{
				Source: fmt.Sprintf("%v", source),
				Target: fmt.Sprintf("%v", target),
				Type:   fmt.Sprintf("%v", relType),
				Count:  toInt(cnt),
			})
		}
		if err := edgesResult.Err(); err != nil {
			return nil, fmt.Errorf("package structure: edges iteration failed: %w", err)
		}

		// Determine the package name to return (prefer qualified_name).
		resolvedName := packageName
		nameQuery := `
			MATCH (p:Package)
			WHERE p.project_id = $projectId
				AND (p.qualified_name = $packageName OR p.name = $packageName)
			RETURN p.qualified_name AS qn
			LIMIT 1
		`
		nameResult, err := tx.Run(ctx, nameQuery, map[string]any{
			"projectId":   projectID,
			"packageName": packageName,
		})
		if err == nil && nameResult.Next(ctx) {
			if qn, _ := nameResult.Record().Get("qn"); qn != nil {
				resolvedName = fmt.Sprintf("%v", qn)
			}
		}

		return &PackageStructureData{
			PackageName: resolvedName,
			Entities:    entities,
			Edges:       edges,
		}, nil
	})

	if err != nil {
		return nil, err
	}

	return result.(*PackageStructureData), nil
}
