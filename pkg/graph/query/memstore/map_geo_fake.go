package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// MapGeoFake is an in-memory query.MapGeoReader. Tests seed layout versions and
// facts per project so Map GeoJSON service behavior is testable without Neo4j.
type MapGeoFake struct {
	Versions      map[string]string
	Facts         map[string]query.MapGeoFacts
	VersionErrors map[string]error
	FactErrors    map[string]error
}

var _ query.MapGeoReader = (*MapGeoFake)(nil)

func (f *MapGeoFake) LatestMapGeoVersion(_ context.Context, projectID string) (string, error) {
	if f == nil {
		return "", nil
	}
	if err := f.VersionErrors[projectID]; err != nil {
		return "", err
	}
	return f.Versions[projectID], nil
}

func (f *MapGeoFake) ReadMapGeoFacts(_ context.Context, projectID string) (query.MapGeoFacts, error) {
	if f == nil {
		return query.MapGeoFacts{}, nil
	}
	if err := f.FactErrors[projectID]; err != nil {
		return query.MapGeoFacts{}, err
	}
	return f.Facts[projectID], nil
}
