package memstore

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type ProjectGraphKey struct {
	ProjectID string
	MaxNodes  int
}

// GraphBrowseFake is an in-memory query.GraphBrowseReader for Graph service tests.
type GraphBrowseFake struct {
	ProjectGraphs         map[ProjectGraphKey]*query.GraphData
	ProjectGraphError     map[ProjectGraphKey]error
	LayoutData            map[string]*query.LayoutCommunitiesData
	LayoutErrors          map[string]error
	PackageGraphs         map[string]*query.PackageGraphData
	PackageGraphErrs      map[string]error
	PackageStructures     map[string]*query.PackageStructureData
	PackageStructErrs     map[string]error
	SubgraphsByEntityIDs  map[string]*query.GraphData
	SubgraphEntityIDErrs  map[string]error
	SubgraphEntityIDCalls []SubgraphByEntityIDsCall
	SubgraphsByNames      map[string]*query.GraphData
	SubgraphNameErrs      map[string]error
	SubgraphByNameCalls   []SubgraphByNamesCall
	// NeighborsByEID[projectID][elementID] = 1-hop neighbor element IDs.
	NeighborsByEID      map[string]map[string][]string
	NeighborsByEIDErrs  map[string]error
	NeighborsByEIDCalls []NeighborsByElementIDCall
	// ResolvedElementIDs[projectID][elementID] = traversal key (property id / qname).
	ResolvedElementIDs map[string]map[string]string
	ResolveErrs        map[string]error
	ResolveCalls       []ResolveElementIDsCall
	// CommunityMemberGraphs[projectID][communityID] = drill-down subgraph.
	CommunityMemberGraphs map[string]map[string]*query.GraphData
	CommunityMemberErrs   map[string]error
	CommunityMemberCalls  []CommunityMembersCall
}

var _ query.GraphBrowseReader = (*GraphBrowseFake)(nil)

type SubgraphByEntityIDsCall struct {
	ProjectID string
	EntityIDs []string
}

type SubgraphByNamesCall struct {
	ProjectID string
	Names     []string
}

type NeighborsByElementIDCall struct {
	ProjectID  string
	ElementIDs []string
}

type ResolveElementIDsCall struct {
	ProjectID  string
	ElementIDs []string
}

type CommunityMembersCall struct {
	ProjectID   string
	CommunityID string
	Limit       int
}

func (f *GraphBrowseFake) ProjectGraph(_ context.Context, projectID string, maxNodes int) (*query.GraphData, error) {
	if f == nil {
		return nil, nil
	}
	key := ProjectGraphKey{ProjectID: projectID, MaxNodes: maxNodes}
	if err := f.ProjectGraphError[key]; err != nil {
		return nil, err
	}
	return f.ProjectGraphs[key], nil
}

func (f *GraphBrowseFake) LayoutCommunities(_ context.Context, projectID string) (*query.LayoutCommunitiesData, error) {
	if f == nil {
		return nil, nil
	}
	if err := f.LayoutErrors[projectID]; err != nil {
		return nil, err
	}
	return f.LayoutData[projectID], nil
}

func (f *GraphBrowseFake) PackageGraph(_ context.Context, projectID string) (*query.PackageGraphData, error) {
	if f == nil {
		return nil, nil
	}
	if err := f.PackageGraphErrs[projectID]; err != nil {
		return nil, err
	}
	return f.PackageGraphs[projectID], nil
}

func (f *GraphBrowseFake) PackageStructure(_ context.Context, projectID, packageName string) (*query.PackageStructureData, error) {
	if f == nil {
		return nil, nil
	}
	key := PackageStructureKey(projectID, packageName)
	if err := f.PackageStructErrs[key]; err != nil {
		return nil, err
	}
	return f.PackageStructures[key], nil
}

func (f *GraphBrowseFake) SubgraphByEntityIDs(_ context.Context, projectID string, entityIDs []string) (*query.GraphData, error) {
	if f == nil {
		return nil, nil
	}
	ids := append([]string(nil), entityIDs...)
	f.SubgraphEntityIDCalls = append(f.SubgraphEntityIDCalls, SubgraphByEntityIDsCall{ProjectID: projectID, EntityIDs: ids})
	key := SubgraphByEntityIDsKey(projectID, entityIDs)
	if err := f.SubgraphEntityIDErrs[key]; err != nil {
		return nil, err
	}
	return f.SubgraphsByEntityIDs[key], nil
}

func (f *GraphBrowseFake) SubgraphByNames(_ context.Context, projectID string, names []string) (*query.GraphData, error) {
	if f == nil {
		return nil, nil
	}
	copied := append([]string(nil), names...)
	f.SubgraphByNameCalls = append(f.SubgraphByNameCalls, SubgraphByNamesCall{ProjectID: projectID, Names: copied})
	key := SubgraphByNamesKey(projectID, names)
	if err := f.SubgraphNameErrs[key]; err != nil {
		return nil, err
	}
	return f.SubgraphsByNames[key], nil
}

func (f *GraphBrowseFake) NeighborsByElementID(_ context.Context, projectID string, elementIDs []string) (map[string][]string, error) {
	if f == nil {
		return nil, nil
	}
	copied := append([]string(nil), elementIDs...)
	f.NeighborsByEIDCalls = append(f.NeighborsByEIDCalls, NeighborsByElementIDCall{ProjectID: projectID, ElementIDs: copied})
	if err := f.NeighborsByEIDErrs[projectID]; err != nil {
		return nil, err
	}
	adj := f.NeighborsByEID[projectID]
	out := make(map[string][]string)
	for _, id := range elementIDs {
		if neighbors, ok := adj[id]; ok {
			out[id] = append([]string(nil), neighbors...)
		}
	}
	return out, nil
}

func (f *GraphBrowseFake) ResolveElementIDs(_ context.Context, projectID string, elementIDs []string) (map[string]string, error) {
	if f == nil {
		return nil, nil
	}
	copied := append([]string(nil), elementIDs...)
	f.ResolveCalls = append(f.ResolveCalls, ResolveElementIDsCall{ProjectID: projectID, ElementIDs: copied})
	if err := f.ResolveErrs[projectID]; err != nil {
		return nil, err
	}
	resolved := f.ResolvedElementIDs[projectID]
	out := make(map[string]string)
	for _, id := range elementIDs {
		if key, ok := resolved[id]; ok && key != "" {
			out[id] = key
		}
	}
	return out, nil
}

func (f *GraphBrowseFake) CommunityMembers(_ context.Context, projectID, communityID string, limit int) (*query.GraphData, error) {
	if f == nil {
		return nil, nil
	}
	f.CommunityMemberCalls = append(f.CommunityMemberCalls, CommunityMembersCall{ProjectID: projectID, CommunityID: communityID, Limit: limit})
	if err := f.CommunityMemberErrs[projectID]; err != nil {
		return nil, err
	}
	byCommunity := f.CommunityMemberGraphs[projectID]
	if byCommunity == nil {
		return &query.GraphData{}, nil
	}
	if data := byCommunity[communityID]; data != nil {
		return data, nil
	}
	return &query.GraphData{}, nil
}

func PackageStructureKey(projectID, packageName string) string {
	return fmt.Sprintf("%s:%s", projectID, packageName)
}

func SubgraphByEntityIDsKey(projectID string, entityIDs []string) string {
	return graphBrowseListKey(projectID, entityIDs)
}

func SubgraphByNamesKey(projectID string, names []string) string {
	return graphBrowseListKey(projectID, names)
}

func graphBrowseListKey(projectID string, values []string) string {
	copied := append([]string(nil), values...)
	sort.Strings(copied)
	return fmt.Sprintf("%s:%s", projectID, strings.Join(copied, "\x00"))
}
