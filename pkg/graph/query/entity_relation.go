package query

import "context"

// ImplementorInfo describes a type that implements an interface.
type ImplementorInfo struct {
	TypeID     string `json:"type_id"`
	TypeName   string `json:"type_name"`
	Kind       string `json:"kind"`
	ViaPointer bool   `json:"via_pointer"`
	File       string `json:"file,omitempty"`
	StartLine  int    `json:"start_line,omitempty"`
}

// InterfaceInfo describes an interface implemented by a type.
type InterfaceInfo struct {
	InterfaceID   string `json:"interface_id"`
	InterfaceName string `json:"interface_name"`
	MethodCount   int    `json:"method_count,omitempty"`
	File          string `json:"file,omitempty"`
}

// FieldAccessInfo describes all read/write access to a field or variable.
type FieldAccessInfo struct {
	Readers []EntitySummary `json:"readers"`
	Writers []EntitySummary `json:"writers"`
}

// ImpactReport describes the impact of modifying a code entity.
type ImpactReport struct {
	DirectCallers     []EntitySummary `json:"direct_callers"`
	TransitiveCallers []CallerInfo    `json:"transitive_callers"`
	Implementors      []EntitySummary `json:"implementors,omitempty"`
	Readers           []EntitySummary `json:"readers,omitempty"`
	Writers           []EntitySummary `json:"writers,omitempty"`
	AffectedPackages  []string        `json:"affected_packages"`
}

// EntityRelationReader is the entity relationship graph seam used by Agent tools.
type EntityRelationReader interface {
	Impact(ctx context.Context, projectID, entityID string, maxDepth int) (*ImpactReport, error)
	Implementations(ctx context.Context, projectID, interfaceID string) ([]ImplementorInfo, error)
	InterfacesOf(ctx context.Context, projectID, typeID string) ([]InterfaceInfo, error)
	FieldAccess(ctx context.Context, projectID, fieldID string) (*FieldAccessInfo, error)
}
