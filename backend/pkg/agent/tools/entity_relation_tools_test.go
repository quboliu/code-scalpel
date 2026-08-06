package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestAnalyzeImpactToolUsesEntityRelationReader(t *testing.T) {
	fake := &memstore.EntityRelationFake{
		ImpactFunc: func(_ context.Context, projectID, entityID string, maxDepth int) (*query.ImpactReport, error) {
			return &query.ImpactReport{
				DirectCallers:     []query.EntitySummary{{ID: projectID, Name: entityID}},
				TransitiveCallers: []query.CallerInfo{{Depth: maxDepth}},
				AffectedPackages:  []string{"pkg/api"},
			}, nil
		},
	}
	tool := &AnalyzeImpactTool{Relations: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "entity_id": "svc", "max_depth": 4})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	report, ok := got.(*query.ImpactReport)
	if !ok {
		t.Fatalf("Execute returned %T, want *query.ImpactReport", got)
	}
	if len(report.DirectCallers) != 1 || report.DirectCallers[0].Name != "svc" || report.TransitiveCallers[0].Depth != 4 {
		t.Fatalf("report = %#v, want scripted impact", report)
	}
	if len(fake.ImpactCalls) != 1 || fake.ImpactCalls[0] != (memstore.ImpactCall{ProjectID: "p1", EntityID: "svc", MaxDepth: 4}) {
		t.Fatalf("calls = %#v, want p1/svc/4", fake.ImpactCalls)
	}
}

func TestGetImplementationsToolUsesEntityRelationReader(t *testing.T) {
	fake := &memstore.EntityRelationFake{
		ImplementationsFunc: func(_ context.Context, projectID, interfaceID string) ([]query.ImplementorInfo, error) {
			return []query.ImplementorInfo{{TypeID: projectID, TypeName: interfaceID, ViaPointer: true}}, nil
		},
	}
	tool := &GetImplementationsTool{Relations: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "interface_id": "iface"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	implementors, ok := got.([]query.ImplementorInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.ImplementorInfo", got)
	}
	if len(implementors) != 1 || implementors[0].TypeName != "iface" || !implementors[0].ViaPointer {
		t.Fatalf("implementors = %#v, want scripted implementor", implementors)
	}
	if len(fake.ImplementationsCalls) != 1 || fake.ImplementationsCalls[0] != (memstore.ImplementationsCall{ProjectID: "p1", InterfaceID: "iface"}) {
		t.Fatalf("calls = %#v, want p1/iface", fake.ImplementationsCalls)
	}
}

func TestGetInterfacesOfToolUsesEntityRelationReader(t *testing.T) {
	fake := &memstore.EntityRelationFake{
		InterfacesOfFunc: func(_ context.Context, projectID, typeID string) ([]query.InterfaceInfo, error) {
			return []query.InterfaceInfo{{InterfaceID: projectID, InterfaceName: typeID, MethodCount: 3}}, nil
		},
	}
	tool := &GetInterfacesOfTool{Relations: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "type_id": "typ"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	interfaces, ok := got.([]query.InterfaceInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.InterfaceInfo", got)
	}
	if len(interfaces) != 1 || interfaces[0].InterfaceName != "typ" || interfaces[0].MethodCount != 3 {
		t.Fatalf("interfaces = %#v, want scripted interface", interfaces)
	}
	if len(fake.InterfacesOfCalls) != 1 || fake.InterfacesOfCalls[0] != (memstore.InterfacesOfCall{ProjectID: "p1", TypeID: "typ"}) {
		t.Fatalf("calls = %#v, want p1/typ", fake.InterfacesOfCalls)
	}
}

func TestGetFieldAccessToolUsesEntityRelationReader(t *testing.T) {
	fake := &memstore.EntityRelationFake{
		FieldAccessFunc: func(_ context.Context, projectID, fieldID string) (*query.FieldAccessInfo, error) {
			return &query.FieldAccessInfo{
				Readers: []query.EntitySummary{{ID: projectID}},
				Writers: []query.EntitySummary{{ID: fieldID}},
			}, nil
		},
	}
	tool := &GetFieldAccessTool{Relations: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "field_id": "field"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	access, ok := got.(*query.FieldAccessInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want *query.FieldAccessInfo", got)
	}
	if len(access.Readers) != 1 || access.Readers[0].ID != "p1" || len(access.Writers) != 1 || access.Writers[0].ID != "field" {
		t.Fatalf("access = %#v, want scripted field access", access)
	}
	if len(fake.FieldAccessCalls) != 1 || fake.FieldAccessCalls[0] != (memstore.FieldAccessCall{ProjectID: "p1", FieldID: "field"}) {
		t.Fatalf("calls = %#v, want p1/field", fake.FieldAccessCalls)
	}
}

func TestEntityRelationToolsReturnConfiguredError(t *testing.T) {
	tests := []struct {
		name string
		run  func() error
	}{
		{
			name: "analyze_impact",
			run: func() error {
				_, err := (&AnalyzeImpactTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "entity_id": "svc"})
				return err
			},
		},
		{
			name: "get_implementations",
			run: func() error {
				_, err := (&GetImplementationsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "interface_id": "iface"})
				return err
			},
		},
		{
			name: "get_interfaces_of",
			run: func() error {
				_, err := (&GetInterfacesOfTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "type_id": "typ"})
				return err
			},
		},
		{
			name: "get_field_access",
			run: func() error {
				_, err := (&GetFieldAccessTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "field_id": "field"})
				return err
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.run(); err == nil {
				t.Fatalf("Execute returned nil error, want reader configuration error")
			}
		})
	}
}
