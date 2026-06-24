package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// EntityRelationAdapter satisfies query.EntityRelationReader against Neo4j.
type EntityRelationAdapter struct {
	client *neo4jclient.Client
}

func NewEntityRelationAdapter(client *neo4jclient.Client) *EntityRelationAdapter {
	return &EntityRelationAdapter{client: client}
}

var _ query.EntityRelationReader = (*EntityRelationAdapter)(nil)

func (a *EntityRelationAdapter) Impact(ctx context.Context, projectID, entityID string, maxDepth int) (*query.ImpactReport, error) {
	report, err := a.client.AnalyzeImpact(ctx, projectID, entityID, maxDepth)
	if err != nil {
		return nil, err
	}
	return mapImpactReport(report), nil
}

func (a *EntityRelationAdapter) Implementations(ctx context.Context, projectID, interfaceID string) ([]query.ImplementorInfo, error) {
	implementors, err := a.client.GetImplementations(ctx, projectID, interfaceID)
	if err != nil {
		return nil, err
	}
	return mapImplementorInfos(implementors), nil
}

func (a *EntityRelationAdapter) InterfacesOf(ctx context.Context, projectID, typeID string) ([]query.InterfaceInfo, error) {
	interfaces, err := a.client.GetInterfacesOf(ctx, projectID, typeID)
	if err != nil {
		return nil, err
	}
	return mapInterfaceInfos(interfaces), nil
}

func (a *EntityRelationAdapter) FieldAccess(ctx context.Context, projectID, fieldID string) (*query.FieldAccessInfo, error) {
	access, err := a.client.GetFieldAccess(ctx, projectID, fieldID)
	if err != nil {
		return nil, err
	}
	return mapFieldAccessInfo(access), nil
}

func mapImpactReport(in *neo4jclient.ImpactReport) *query.ImpactReport {
	if in == nil {
		return nil
	}
	return &query.ImpactReport{
		DirectCallers:     mapEntitySummaries(in.DirectCallers),
		TransitiveCallers: mapCallerInfos(in.TransitiveCallers),
		Implementors:      mapEntitySummaries(in.Implementors),
		Readers:           mapEntitySummaries(in.Readers),
		Writers:           mapEntitySummaries(in.Writers),
		AffectedPackages:  append([]string(nil), in.AffectedPackages...),
	}
}

func mapImplementorInfos(in []neo4jclient.ImplementorInfo) []query.ImplementorInfo {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.ImplementorInfo, 0, len(in))
	for _, item := range in {
		out = append(out, query.ImplementorInfo{
			TypeID:     item.TypeID,
			TypeName:   item.TypeName,
			Kind:       item.Kind,
			ViaPointer: item.ViaPointer,
			File:       item.File,
			StartLine:  item.StartLine,
		})
	}
	return out
}

func mapInterfaceInfos(in []neo4jclient.InterfaceInfo) []query.InterfaceInfo {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.InterfaceInfo, 0, len(in))
	for _, item := range in {
		out = append(out, query.InterfaceInfo{
			InterfaceID:   item.InterfaceID,
			InterfaceName: item.InterfaceName,
			MethodCount:   item.MethodCount,
			File:          item.File,
		})
	}
	return out
}

func mapFieldAccessInfo(in *neo4jclient.FieldAccessInfo) *query.FieldAccessInfo {
	if in == nil {
		return nil
	}
	return &query.FieldAccessInfo{
		Readers: mapEntitySummaries(in.Readers),
		Writers: mapEntitySummaries(in.Writers),
	}
}
