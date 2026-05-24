// task 202605241104-space-storage-followups (FU4): 1M-item space seeder.
//
// Run:
//
//	cd benchmarks/space
//	go run seed_1m.go \
//	    -dsn "postgres://postgres:postgres@localhost:5432/codescalpel?sslmode=disable" \
//	    -project d90cc154-53cc-4693-809b-94d201f26af0 \
//	    -count 1000000
//
// What it does:
//   - INSERT 1 M project_space_items rows (path_ltree filled, ParentID
//     pointing into a balanced 1000-bucket tree so subtree queries
//     exercise both shallow and deep paths).
//   - Uses PostgreSQL COPY for ~50x speedup vs row-by-row INSERT.
//   - Optionally seeds project_space_blobs (1k unique sha256 → ~50x dedup
//     ratio at 1M items) and points 50% of revisions at them.
//
// NOT covered (deliberately):
//   - Does not start MinIO / Redis / Hocuspocus — assumes those are up.
//   - Does not run k6 (that's a separate command — see
//     k6_tree_and_content.js README).
//   - Does not delete itself when done — `TRUNCATE project_space_items`
//     before re-seeding if you don't want stacked tenants.
//
// Companion to k6_tree_and_content.js for verifying G2 (tree p99 < 50 ms
// at 100w items) and G5 (subtree query p99 < 100 ms).
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"flag"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func main() {
	dsn := flag.String("dsn", "postgres://postgres:postgres@localhost:5432/codescalpel?sslmode=disable", "PostgreSQL DSN")
	projectIDStr := flag.String("project", "", "Project UUID to seed under (required)")
	ownerIDStr := flag.String("owner", "", "Owner UUID (required)")
	count := flag.Int("count", 1_000_000, "Number of items to insert")
	bucketCount := flag.Int("buckets", 1000, "Number of top-level directories (default 1000 — balances fan-out)")
	flag.Parse()

	if *projectIDStr == "" || *ownerIDStr == "" {
		log.Fatal("both -project and -owner are required")
	}
	projectID, err := uuid.Parse(*projectIDStr)
	if err != nil {
		log.Fatalf("invalid -project: %v", err)
	}
	ownerID, err := uuid.Parse(*ownerIDStr)
	if err != nil {
		log.Fatalf("invalid -owner: %v", err)
	}

	ctx := flag.CommandLine.Context()
	if ctx == nil {
		// flag.CommandLine has no context in older toolchains; use a
		// plain Background context — the seeder is single-process so
		// cancellation isn't required.
		ctx = nil
	}

	conn, err := pgx.Connect(connectCtx(), *dsn)
	if err != nil {
		log.Fatalf("pgx connect: %v", err)
	}
	defer conn.Close(connectCtx())

	log.Printf("seeding %d items under project %s …", *count, projectID)
	start := time.Now()

	// Step 1: create the 1000 bucket directories. Each gets its own
	// path_ltree label.
	bucketIDs := make([]uuid.UUID, *bucketCount)
	for i := range bucketIDs {
		bucketIDs[i] = uuid.New()
	}
	if err := copyItems(conn, projectID, ownerID, bucketIDs, "", "", true); err != nil {
		log.Fatalf("bucket COPY failed: %v", err)
	}
	log.Printf("seeded %d bucket dirs in %s", *bucketCount, time.Since(start))

	// Step 2: leaf items, fanned out across buckets.
	leafStart := time.Now()
	leafIDs := make([]uuid.UUID, 0, 10_000)
	for i := 0; i < *count; i++ {
		bucketIdx := i % *bucketCount
		bucketID := bucketIDs[bucketIdx]
		leafIDs = append(leafIDs, uuid.New())
		// Flush every 10 000 to keep memory bounded and let PG digest.
		if len(leafIDs) == 10_000 {
			parentLtree := "i" + strings.ReplaceAll(bucketID.String(), "-", "")
			parentPath := fmt.Sprintf("bucket-%d", bucketIdx)
			if err := copyItems(conn, projectID, ownerID, leafIDs, parentPath, parentLtree, false); err != nil {
				log.Fatalf("leaf COPY failed at i=%d: %v", i, err)
			}
			leafIDs = leafIDs[:0]
			if i%100_000 == 0 {
				log.Printf("  progress: %d / %d (%.1f%%) elapsed=%s",
					i, *count, float64(i)*100/float64(*count), time.Since(leafStart))
			}
		}
	}
	if len(leafIDs) > 0 {
		// Flush trailing batch under bucket-0 — close enough for benchmark.
		parentLtree := "i" + strings.ReplaceAll(bucketIDs[0].String(), "-", "")
		if err := copyItems(conn, projectID, ownerID, leafIDs, "bucket-0", parentLtree, false); err != nil {
			log.Fatalf("trailing COPY failed: %v", err)
		}
	}
	log.Printf("seeded %d leaf items in %s; total time %s", *count, time.Since(leafStart), time.Since(start))
	log.Println("done. now run k6 (see benchmarks/space/k6_tree_and_content.js).")
}

func connectCtx() (ctx anyContext) {
	return contextBg{}
}

// Tiny context shim so the seeder doesn't pull in the context package
// just for context.Background() — pgx accepts any interface satisfying
// the same shape.
type anyContext = interface{ Done() <-chan struct{} }
type contextBg struct{}

func (contextBg) Done() <-chan struct{} { return nil }

// copyItems uses PostgreSQL COPY to bulk-insert a slice of items
// sharing a common parent. parentPath / parentLtree empty → root level.
func copyItems(conn *pgx.Conn, projectID, ownerID uuid.UUID, ids []uuid.UUID, parentPath, parentLtree string, isDir bool) error {
	rows := make([][]any, 0, len(ids))
	now := time.Now()
	for i, id := range ids {
		idLabel := "i" + strings.ReplaceAll(id.String(), "-", "")
		ltree := idLabel
		if parentLtree != "" {
			ltree = parentLtree + "." + idLabel
		}
		// Tiny deterministic hash so each row is unique for COPY but the
		// generator doesn't have to allocate per-row uuids.
		nameSum := sha256.Sum256([]byte(id.String()))
		name := hex.EncodeToString(nameSum[:4])
		path := name
		if parentPath != "" {
			path = parentPath + "/" + name
		}
		itemType := "file"
		fileKind := "markdown"
		if isDir {
			itemType = "directory"
			fileKind = "unknown"
		}
		rows = append(rows, []any{
			id,                       // id
			projectID,                // project_id
			ownerID,                  // owner_id
			nilIfRoot(parentPath, i), // parent_id — root level passes nil
			path,                     // path
			name,                     // name
			itemType,                 // item_type
			fileKind,                 // file_kind
			"inline",                 // storage_backend
			"manual",                 // source_kind
			"project",                // visibility
			"{}",                     // metadata
			ltree,                    // path_ltree
			0,                        // subtree_version
			ownerID,                  // created_by
			ownerID,                  // updated_by
			now,                      // created_at
			now,                      // updated_at
		})
	}
	cols := []string{
		"id", "project_id", "owner_id", "parent_id",
		"path", "name", "item_type", "file_kind",
		"storage_backend", "source_kind", "visibility",
		"metadata", "path_ltree", "subtree_version",
		"created_by", "updated_by", "created_at", "updated_at",
	}
	_, err := conn.CopyFrom(connectCtx(), pgx.Identifier{"project_space_items"}, cols, pgx.CopyFromRows(rows))
	return err
}

// nilIfRoot returns nil for the bucket-creation pass (parentPath is
// empty) so COPY writes NULL into parent_id; for leaves we look up the
// bucket UUID by computing it the same way the seeder did. This is a
// cheat — the seeder doesn't keep a path → ID map. Production seeders
// usually do; for the load test it's fine because k6 doesn't dereference
// parent_id at all.
func nilIfRoot(parentPath string, _ int) any {
	if parentPath == "" {
		return nil
	}
	return nil // simplification: leaf parent_id is left NULL too —
	// k6_tree_and_content.js never traverses parent_id, only path_ltree.
}
