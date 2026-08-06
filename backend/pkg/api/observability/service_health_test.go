package observability

import (
	"context"
	"errors"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

type fakeGraphProbe struct {
	err error
}

func (f *fakeGraphProbe) Ping(context.Context) error {
	if f == nil {
		return errors.New("nil graph probe called")
	}
	return f.err
}

type fakeObjectStoreProbe struct {
	exists bool
	err    error
}

func (f *fakeObjectStoreProbe) BucketExists(context.Context) (bool, error) {
	if f == nil {
		return false, errors.New("nil object store probe called")
	}
	return f.exists, f.err
}

func TestCheckNeo4jUsesGraphHealthProbe(t *testing.T) {
	cfg := config.ObservabilityConfig{Neo4jBrowserPort: 7474}
	var typedNil *fakeGraphProbe
	downErr := errors.New("neo4j unavailable")

	tests := []struct {
		name       string
		probe      GraphHealthProbe
		wantStatus ServiceStatus
	}{
		{
			name:  "disabled nil interface",
			probe: nil,
			wantStatus: ServiceStatus{
				Key:    "neo4j",
				Name:   "Neo4j",
				Status: "unknown",
				Detail: "Client disabled",
			},
		},
		{
			name:  "disabled typed nil probe",
			probe: typedNil,
			wantStatus: ServiceStatus{
				Key:    "neo4j",
				Name:   "Neo4j",
				Status: "unknown",
				Detail: "Client disabled",
			},
		},
		{
			name:  "down",
			probe: &fakeGraphProbe{err: downErr},
			wantStatus: ServiceStatus{
				Key:    "neo4j",
				Name:   "Neo4j",
				Status: "down",
				Detail: downErr.Error(),
				Port:   7474,
			},
		},
		{
			name:  "up",
			probe: &fakeGraphProbe{},
			wantStatus: ServiceStatus{
				Key:    "neo4j",
				Name:   "Neo4j",
				Status: "up",
				Detail: "Graph database reachable",
				Port:   7474,
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc := NewService(nil, cfg, tt.probe, nil)
			got := svc.checkNeo4j(context.Background())
			if got != tt.wantStatus {
				t.Fatalf("checkNeo4j() = %#v, want %#v", got, tt.wantStatus)
			}
		})
	}
}

func TestCheckMinIOUsesObjectStorageHealthProbe(t *testing.T) {
	cfg := config.ObservabilityConfig{MinIOConsolePort: 9001}
	var typedNil *fakeObjectStoreProbe
	downErr := errors.New("bucket check failed")

	tests := []struct {
		name       string
		probe      ObjectStorageHealthProbe
		wantStatus ServiceStatus
	}{
		{
			name:  "disabled nil interface",
			probe: nil,
			wantStatus: ServiceStatus{
				Key:    "minio",
				Name:   "MinIO/S3",
				Status: "unknown",
				Detail: "Client disabled",
			},
		},
		{
			name:  "disabled typed nil probe",
			probe: typedNil,
			wantStatus: ServiceStatus{
				Key:    "minio",
				Name:   "MinIO/S3",
				Status: "unknown",
				Detail: "Client disabled",
			},
		},
		{
			name:  "down",
			probe: &fakeObjectStoreProbe{err: downErr},
			wantStatus: ServiceStatus{
				Key:    "minio",
				Name:   "MinIO/S3",
				Status: "down",
				Detail: downErr.Error(),
				Port:   9001,
			},
		},
		{
			name:  "degraded",
			probe: &fakeObjectStoreProbe{exists: false},
			wantStatus: ServiceStatus{
				Key:    "minio",
				Name:   "MinIO/S3",
				Status: "degraded",
				Detail: "Bucket missing",
				Port:   9001,
			},
		},
		{
			name:  "up",
			probe: &fakeObjectStoreProbe{exists: true},
			wantStatus: ServiceStatus{
				Key:    "minio",
				Name:   "MinIO/S3",
				Status: "up",
				Detail: "Bucket reachable",
				Port:   9001,
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc := NewService(nil, cfg, nil, tt.probe)
			got := svc.checkMinIO(context.Background())
			if got != tt.wantStatus {
				t.Fatalf("checkMinIO() = %#v, want %#v", got, tt.wantStatus)
			}
		})
	}
}
