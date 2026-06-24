package memstore

import (
	"context"
	"fmt"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type ProjectGraphKey struct {
	ProjectID string
	MaxNodes  int
}

// GraphBrowseFake is an in-memory query.GraphBrowseReader for Graph service tests.
type GraphBrowseFake struct {
	ProjectGraphs     map[ProjectGraphKey]*neo4jclient.GraphData
	ProjectGraphError map[ProjectGraphKey]error
	LayoutData        map[string]*neo4jclient.LayoutCommunitiesData
	LayoutErrors      map[string]error
	PackageGraphs     map[string]*neo4jclient.PackageGraphData
	PackageGraphErrs  map[string]error
	PackageStructures map[string]*neo4jclient.PackageStructureData
	PackageStructErrs map[string]error
}

var _ query.GraphBrowseReader = (*GraphBrowseFake)(nil)

func (f *GraphBrowseFake) ProjectGraph(_ context.Context, projectID string, maxNodes int) (*neo4jclient.GraphData, error) {
	if f == nil {
		return nil, nil
	}
	key := ProjectGraphKey{ProjectID: projectID, MaxNodes: maxNodes}
	if err := f.ProjectGraphError[key]; err != nil {
		return nil, err
	}
	return f.ProjectGraphs[key], nil
}

func (f *GraphBrowseFake) LayoutCommunities(_ context.Context, projectID string) (*neo4jclient.LayoutCommunitiesData, error) {
	if f == nil {
		return nil, nil
	}
	if err := f.LayoutErrors[projectID]; err != nil {
		return nil, err
	}
	return f.LayoutData[projectID], nil
}

func (f *GraphBrowseFake) PackageGraph(_ context.Context, projectID string) (*neo4jclient.PackageGraphData, error) {
	if f == nil {
		return nil, nil
	}
	if err := f.PackageGraphErrs[projectID]; err != nil {
		return nil, err
	}
	return f.PackageGraphs[projectID], nil
}

func (f *GraphBrowseFake) PackageStructure(_ context.Context, projectID, packageName string) (*neo4jclient.PackageStructureData, error) {
	if f == nil {
		return nil, nil
	}
	key := PackageStructureKey(projectID, packageName)
	if err := f.PackageStructErrs[key]; err != nil {
		return nil, err
	}
	return f.PackageStructures[key], nil
}

func PackageStructureKey(projectID, packageName string) string {
	return fmt.Sprintf("%s:%s", projectID, packageName)
}
