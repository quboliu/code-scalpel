package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// FileGraphAdapter satisfies query.FileGraphReader against Neo4j.
type FileGraphAdapter struct {
	client *neo4jclient.Client
}

func NewFileGraphAdapter(client *neo4jclient.Client) *FileGraphAdapter {
	return &FileGraphAdapter{client: client}
}

var _ query.FileGraphReader = (*FileGraphAdapter)(nil)

func (a *FileGraphAdapter) FileGraph(ctx context.Context, projectID, filePath string, maxExternal int) (*query.FileGraphResult, error) {
	result, err := a.client.GetFileGraph(ctx, projectID, filePath, maxExternal)
	if err != nil {
		return nil, err
	}
	return mapFileGraphResult(result), nil
}

func mapFileGraphResult(in *neo4jclient.FileGraphResult) *query.FileGraphResult {
	if in == nil {
		return nil
	}
	return &query.FileGraphResult{
		Nodes:         mapFileGraphNodes(in.Nodes),
		Edges:         mapFileGraphEdges(in.Edges),
		FilePath:      in.FilePath,
		InternalCount: in.InternalCount,
		ExternalCount: in.ExternalCount,
		Truncated:     in.Truncated,
	}
}

func mapFileGraphNodes(in []neo4jclient.FileGraphNode) []query.FileGraphNode {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.FileGraphNode, 0, len(in))
	for _, node := range in {
		out = append(out, query.FileGraphNode{
			ID:            node.ID,
			StableID:      node.StableID,
			Name:          node.Name,
			QualifiedName: node.QualifiedName,
			Type:          node.Type,
			File:          node.File,
			StartLine:     node.StartLine,
			EndLine:       node.EndLine,
			Internal:      node.Internal,
		})
	}
	return out
}

func mapFileGraphEdges(in []neo4jclient.FileGraphEdge) []query.FileGraphEdge {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.FileGraphEdge, 0, len(in))
	for _, edge := range in {
		out = append(out, query.FileGraphEdge{
			Source: edge.Source,
			Target: edge.Target,
			Type:   edge.Type,
		})
	}
	return out
}
