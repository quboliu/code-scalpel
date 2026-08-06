package neo4j

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// Migration defines a single schema migration step.
type Migration struct {
	Version     int
	Description string
	Up          func(ctx context.Context, c *Client) error
}

// migrations is the ordered list of schema migrations.
var migrations = []Migration{
	{
		Version:     1,
		Description: "初始 schema：基础节点索引",
		Up: func(ctx context.Context, c *Client) error {
			return c.EnsureIndexes(ctx)
		},
	},
	{
		Version:     2,
		Description: "新增 Snapshot 索引和时间属性索引",
		Up: func(ctx context.Context, c *Client) error {
			indexes := []string{
				"CREATE INDEX idx_snapshot_project IF NOT EXISTS FOR (s:Snapshot) ON (s.project_id)",
				"CREATE INDEX idx_snapshot_id IF NOT EXISTS FOR (s:Snapshot) ON (s.id)",
				"CREATE INDEX idx_entity_valid_from IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.valid_from)",
				"CREATE INDEX idx_entity_last_updated IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.last_updated)",
			}
			for _, idx := range indexes {
				if _, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
					_, err := tx.Run(ctx, idx, nil)
					return nil, err
				}); err != nil {
					slog.Warn("migration: failed to create index", "query", idx, "error", err)
				}
			}
			return nil
		},
	},
	{
		Version:     3,
		Description: "新增 Entity 全文索引（name, qualified_name, signature）",
		Up: func(ctx context.Context, c *Client) error {
			return c.EnsureFulltextIndex(ctx)
		},
	},
}

// AutoMigrate checks the current schema version and applies any pending migrations.
func (c *Client) AutoMigrate(ctx context.Context) error {
	current, err := c.getSchemaVersion(ctx)
	if err != nil {
		slog.Warn("failed to read schema version, assuming 0", "error", err)
		current = 0
	}

	applied := 0
	for _, m := range migrations {
		if m.Version <= current {
			continue
		}
		slog.Info("applying schema migration",
			"version", m.Version,
			"description", m.Description)

		if err := m.Up(ctx, c); err != nil {
			return fmt.Errorf("migration %d (%s) failed: %w", m.Version, m.Description, err)
		}

		if err := c.setSchemaVersion(ctx, m.Version, m.Description); err != nil {
			return fmt.Errorf("failed to record schema version %d: %w", m.Version, err)
		}
		applied++
	}

	if applied > 0 {
		slog.Info("schema migrations complete", "applied", applied, "current_version", migrations[len(migrations)-1].Version)
	}
	return nil
}

// getSchemaVersion reads the current schema version from Neo4j.
func (c *Client) getSchemaVersion(ctx context.Context) (int, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (v:SchemaVersion {key: 'current'})
			RETURN v.version AS version
		`, nil)
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return 0, nil // no version node yet
		}
		v, _ := record.Get("version")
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

// setSchemaVersion records the current schema version in Neo4j.
func (c *Client) setSchemaVersion(ctx context.Context, version int, description string) error {
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `
			MERGE (v:SchemaVersion {key: 'current'})
			SET v.version = $version,
			    v.applied_at = datetime($appliedAt),
			    v.description = $description
		`, map[string]any{
			"version":     version,
			"appliedAt":   time.Now().Format(time.RFC3339),
			"description": description,
		})
		return nil, err
	})
	return err
}
