package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type ImpactCall struct {
	ProjectID string
	EntityID  string
	MaxDepth  int
}

type ImplementationsCall struct {
	ProjectID   string
	InterfaceID string
}

type InterfacesOfCall struct {
	ProjectID string
	TypeID    string
}

type FieldAccessCall struct {
	ProjectID string
	FieldID   string
}

// EntityRelationFake is a scriptable in-memory query.EntityRelationReader for tool tests.
type EntityRelationFake struct {
	ImpactFunc           func(context.Context, string, string, int) (*query.ImpactReport, error)
	ImplementationsFunc  func(context.Context, string, string) ([]query.ImplementorInfo, error)
	InterfacesOfFunc     func(context.Context, string, string) ([]query.InterfaceInfo, error)
	FieldAccessFunc      func(context.Context, string, string) (*query.FieldAccessInfo, error)
	ImpactCalls          []ImpactCall
	ImplementationsCalls []ImplementationsCall
	InterfacesOfCalls    []InterfacesOfCall
	FieldAccessCalls     []FieldAccessCall
}

var _ query.EntityRelationReader = (*EntityRelationFake)(nil)

func (f *EntityRelationFake) Impact(ctx context.Context, projectID, entityID string, maxDepth int) (*query.ImpactReport, error) {
	if f != nil {
		f.ImpactCalls = append(f.ImpactCalls, ImpactCall{ProjectID: projectID, EntityID: entityID, MaxDepth: maxDepth})
		if f.ImpactFunc != nil {
			return f.ImpactFunc(ctx, projectID, entityID, maxDepth)
		}
	}
	return nil, nil
}

func (f *EntityRelationFake) Implementations(ctx context.Context, projectID, interfaceID string) ([]query.ImplementorInfo, error) {
	if f != nil {
		f.ImplementationsCalls = append(f.ImplementationsCalls, ImplementationsCall{ProjectID: projectID, InterfaceID: interfaceID})
		if f.ImplementationsFunc != nil {
			return f.ImplementationsFunc(ctx, projectID, interfaceID)
		}
	}
	return nil, nil
}

func (f *EntityRelationFake) InterfacesOf(ctx context.Context, projectID, typeID string) ([]query.InterfaceInfo, error) {
	if f != nil {
		f.InterfacesOfCalls = append(f.InterfacesOfCalls, InterfacesOfCall{ProjectID: projectID, TypeID: typeID})
		if f.InterfacesOfFunc != nil {
			return f.InterfacesOfFunc(ctx, projectID, typeID)
		}
	}
	return nil, nil
}

func (f *EntityRelationFake) FieldAccess(ctx context.Context, projectID, fieldID string) (*query.FieldAccessInfo, error) {
	if f != nil {
		f.FieldAccessCalls = append(f.FieldAccessCalls, FieldAccessCall{ProjectID: projectID, FieldID: fieldID})
		if f.FieldAccessFunc != nil {
			return f.FieldAccessFunc(ctx, projectID, fieldID)
		}
	}
	return nil, nil
}
