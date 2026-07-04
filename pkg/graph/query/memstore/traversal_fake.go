package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// TraversalFake is an in-memory query.TraversalReader. Tests seed paths per
// (project, from, to) and assert how a caller consumes them — no Neo4j. It honors
// the seam's contract: project scoping, depth filtering, and limit capping.
type TraversalFake struct {
	// Paths[projectID][from+"\x00"+to] = candidate paths (shortest first is the
	// test's responsibility to seed; the fake still re-caps to limit).
	Paths map[string]map[string][]query.GraphPath
	// Errors[projectID] = error returned by FindAllPaths.
	Errors map[string]error
	Calls  []FindAllPathsCall
}

var _ query.TraversalReader = (*TraversalFake)(nil)

type FindAllPathsCall struct {
	ProjectID string
	From      string
	To        string
	MaxDepth  int
	Limit     int
}

func pathKey(from, to string) string { return from + "\x00" + to }

func (f *TraversalFake) FindAllPaths(_ context.Context, projectID, from, to string, maxDepth, limit int) ([]query.GraphPath, error) {
	if f == nil {
		return nil, nil
	}
	f.Calls = append(f.Calls, FindAllPathsCall{ProjectID: projectID, From: from, To: to, MaxDepth: maxDepth, Limit: limit})
	if err := f.Errors[projectID]; err != nil {
		return nil, err
	}
	byKey := f.Paths[projectID]
	if byKey == nil {
		return nil, nil
	}
	candidates := byKey[pathKey(from, to)]
	var out []query.GraphPath
	for _, p := range candidates {
		if maxDepth > 0 && p.Depth > maxDepth {
			continue
		}
		out = append(out, p)
		if limit > 0 && len(out) >= limit {
			break
		}
	}
	return out, nil
}
