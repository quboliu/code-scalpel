package neo4j

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"sort"
	"time"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// Snapshot represents a point-in-time analysis snapshot for a project.
type Snapshot struct {
	ID              string    `json:"id"`
	ProjectID       string    `json:"project_id"`
	Version         int       `json:"version"`
	Label           string    `json:"label,omitempty"`
	CommitHash      string    `json:"commit_hash,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
	Status          string    `json:"status"` // active, archived
	NodeCount       int64     `json:"node_count"`
	EdgeCount       int64     `json:"edge_count"`
	NodesAdded      int64     `json:"nodes_added"`
	NodesModified   int64     `json:"nodes_modified"`
	NodesRemoved    int64     `json:"nodes_removed"`
	Language        string    `json:"language,omitempty"`
	AnalyzerVersion string    `json:"analyzer_version,omitempty"`
}

// SnapshotDiffEntry represents a single entity change between two snapshots.
type SnapshotDiffEntry struct {
	EntityID      string `json:"entity_id"`
	Name          string `json:"name"`
	Kind          string `json:"kind"`
	File          string `json:"file,omitempty"`
	ChangeType    string `json:"change_type"` // added, removed, modified
	ChangeSummary string `json:"change_summary,omitempty"`
}

// SnapshotDiff contains the diff between two snapshots.
type SnapshotDiff struct {
	OldSnapshotID string              `json:"old_snapshot_id"`
	NewSnapshotID string              `json:"new_snapshot_id"`
	Added         []SnapshotDiffEntry `json:"added"`
	Removed       []SnapshotDiffEntry `json:"removed"`
	Modified      []SnapshotDiffEntry `json:"modified"`
}

// CreateSnapshot creates a Snapshot metadata node in Neo4j.
func (c *Client) CreateSnapshot(ctx context.Context, snap *Snapshot) error {
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `
			CREATE (s:Snapshot {
				id: $id,
				project_id: $projectId,
				version: $version,
				label: $label,
				commit_hash: $commitHash,
				created_at: datetime($createdAt),
				status: $status,
				node_count: $nodeCount,
				edge_count: $edgeCount,
				nodes_added: $nodesAdded,
				nodes_modified: $nodesModified,
				nodes_removed: $nodesRemoved,
				language: $language,
				analyzer_version: $analyzerVersion
			})
		`, map[string]any{
			"id":              snap.ID,
			"projectId":       snap.ProjectID,
			"version":         snap.Version,
			"label":           snap.Label,
			"commitHash":      snap.CommitHash,
			"createdAt":       snap.CreatedAt.Format(time.RFC3339),
			"status":          snap.Status,
			"nodeCount":       snap.NodeCount,
			"edgeCount":       snap.EdgeCount,
			"nodesAdded":      snap.NodesAdded,
			"nodesModified":   snap.NodesModified,
			"nodesRemoved":    snap.NodesRemoved,
			"language":        snap.Language,
			"analyzerVersion": snap.AnalyzerVersion,
		})
		return nil, err
	})
	return err
}

// ListSnapshots returns all snapshots for a project, ordered by version desc.
func (c *Client) ListSnapshots(ctx context.Context, projectID string) ([]Snapshot, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (s:Snapshot {project_id: $projectId})
			RETURN s
			ORDER BY s.version DESC
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}

		var snapshots []Snapshot
		for cursor.Next(ctx) {
			record := cursor.Record()
			nodeVal, _ := record.Get("s")
			n, ok := nodeVal.(neo4j.Node)
			if !ok {
				continue
			}
			snapshots = append(snapshots, snapshotFromNeo4jNode(n))
		}
		return snapshots, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]Snapshot), nil
}

// GetLatestSnapshotVersion returns the latest snapshot version number for a project.
func (c *Client) GetLatestSnapshotVersion(ctx context.Context, projectID string) (int, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (s:Snapshot {project_id: $projectId})
			RETURN max(s.version) AS max_version
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		v, _ := record.Get("max_version")
		if v == nil {
			return 0, nil
		}
		switch val := v.(type) {
		case int64:
			return int(val), nil
		case int:
			return val, nil
		default:
			return 0, nil
		}
	})
	if err != nil {
		return 0, err
	}
	return result.(int), nil
}

// GetSnapshotDiff computes the diff between two time points.
func (c *Client) GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*SnapshotDiff, error) {
	diff := &SnapshotDiff{}

	// Added: entities with valid_from between old and new
	added, err := c.queryDiffEntries(ctx, projectID, `
		MATCH (n:Entity {project_id: $projectId})
		WHERE n.valid_from > datetime($oldTime) AND n.valid_from <= datetime($newTime)
		  AND NOT n:Deleted
		RETURN n.id AS entity_id, n.name AS name,
		       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       n.file AS file
	`, oldTime, newTime)
	if err != nil {
		return nil, fmt.Errorf("query added: %w", err)
	}
	for i := range added {
		added[i].ChangeType = "added"
	}
	diff.Added = added

	// Removed: entities deleted between old and new
	removed, err := c.queryDiffEntries(ctx, projectID, `
		MATCH (n:Entity:Deleted {project_id: $projectId})
		WHERE n.valid_to > datetime($oldTime) AND n.valid_to <= datetime($newTime)
		RETURN n.id AS entity_id, n.name AS name,
		       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       n.file AS file
	`, oldTime, newTime)
	if err != nil {
		return nil, fmt.Errorf("query removed: %w", err)
	}
	for i := range removed {
		removed[i].ChangeType = "removed"
	}
	diff.Removed = removed

	// Modified: entities that existed before old and were updated between old and new
	modified, err := c.queryDiffEntries(ctx, projectID, `
		MATCH (n:Entity {project_id: $projectId})
		WHERE NOT n:Deleted
		  AND n.valid_from <= datetime($oldTime)
		  AND n.last_updated > datetime($oldTime)
		  AND n.last_updated <= datetime($newTime)
		RETURN n.id AS entity_id, n.name AS name,
		       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind,
		       n.file AS file
	`, oldTime, newTime)
	if err != nil {
		return nil, fmt.Errorf("query modified: %w", err)
	}
	for i := range modified {
		modified[i].ChangeType = "modified"
	}
	diff.Modified = modified

	return diff, nil
}

func (c *Client) queryDiffEntries(ctx context.Context, projectID, query string, oldTime, newTime time.Time) ([]SnapshotDiffEntry, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, map[string]any{
			"projectId": projectID,
			"oldTime":   oldTime.Format(time.RFC3339),
			"newTime":   newTime.Format(time.RFC3339),
		})
		if err != nil {
			return nil, err
		}
		var entries []SnapshotDiffEntry
		for cursor.Next(ctx) {
			r := cursor.Record()
			e := SnapshotDiffEntry{}
			if v, ok := r.Get("entity_id"); ok && v != nil {
				e.EntityID = fmt.Sprintf("%v", v)
			}
			if v, ok := r.Get("name"); ok && v != nil {
				e.Name = fmt.Sprintf("%v", v)
			}
			if v, ok := r.Get("kind"); ok && v != nil {
				e.Kind = fmt.Sprintf("%v", v)
			}
			if v, ok := r.Get("file"); ok && v != nil {
				e.File = fmt.Sprintf("%v", v)
			}
			entries = append(entries, e)
		}
		return entries, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]SnapshotDiffEntry), nil
}

func snapshotFromNeo4jNode(n neo4j.Node) Snapshot {
	s := Snapshot{
		ID:              getStringProp(n.Props, "id"),
		ProjectID:       getStringProp(n.Props, "project_id"),
		Label:           getStringProp(n.Props, "label"),
		CommitHash:      getStringProp(n.Props, "commit_hash"),
		Status:          getStringProp(n.Props, "status"),
		Language:        getStringProp(n.Props, "language"),
		AnalyzerVersion: getStringProp(n.Props, "analyzer_version"),
		Version:         getIntProp(n.Props, "version"),
		NodeCount:       int64(getIntProp(n.Props, "node_count")),
		EdgeCount:       int64(getIntProp(n.Props, "edge_count")),
		NodesAdded:      int64(getIntProp(n.Props, "nodes_added")),
		NodesModified:   int64(getIntProp(n.Props, "nodes_modified")),
		NodesRemoved:    int64(getIntProp(n.Props, "nodes_removed")),
	}
	return s
}

// ComputeContentHash generates a semantic hash for an IR node.
// Position information is excluded so code moves don't count as changes.
func ComputeContentHash(node *irv1.Node) string {
	h := sha256.New()
	h.Write([]byte(node.GetType().String()))
	h.Write([]byte{0})
	h.Write([]byte(node.GetQualifiedName()))
	h.Write([]byte{0})

	// Sort property keys for deterministic hash
	keys := make([]string, 0, len(node.GetProperties()))
	for k := range node.GetProperties() {
		if isSemanticProp(k) {
			keys = append(keys, k)
		}
	}
	sort.Strings(keys)
	for _, k := range keys {
		h.Write([]byte(k))
		h.Write([]byte{0})
		h.Write([]byte(node.GetProperties()[k]))
		h.Write([]byte{0})
	}

	return hex.EncodeToString(h.Sum(nil))[:16] // 16 hex chars = 64 bits, sufficient for change detection
}

// isSemanticProp returns true for properties that represent semantic content.
// Position/doc changes don't count as entity modifications.
func isSemanticProp(key string) bool {
	switch key {
	case "file", "start_line", "end_line", "start_column", "end_column",
		"doc", "line_count", "instruction_count", "comment",
		"is_entry", "is_exit", "function_id":
		return false
	default:
		return true
	}
}
