package worker

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestComputeFingerprintDeterministic(t *testing.T) {
	content := []byte("code scalpel")
	want := "188e56c8fee5ce0b2a5ac12452ddf1ad6dd80f1a1dc0b3221921105ebc112c8c"

	if got := computeFingerprint(content); got != want {
		t.Fatalf("computeFingerprint() = %q, want %q", got, want)
	}
	if got := computeFingerprint(content); got != want {
		t.Fatalf("computeFingerprint() second call = %q, want %q", got, want)
	}
}

func TestDecideUpdateMatrix(t *testing.T) {
	tests := []struct {
		name     string
		existing map[string]*models.ProjectFileFingerprint
		newFps   map[string]*models.ProjectFileFingerprint
		want     UpdateDecision
	}{
		{
			name: "all same",
			existing: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
			},
			newFps: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
			},
			want: UpdateDecisionSkip,
		},
		{
			name: "one changed",
			existing: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
			},
			newFps: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-b"},
			},
			want: UpdateDecisionFull,
		},
		{
			name: "one added",
			existing: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
			},
			newFps: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
				"b.go": {ContentHash: "hash-b"},
			},
			want: UpdateDecisionFull,
		},
		{
			name: "one removed",
			existing: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
				"b.go": {ContentHash: "hash-b"},
			},
			newFps: map[string]*models.ProjectFileFingerprint{
				"a.go": {ContentHash: "hash-a"},
			},
			want: UpdateDecisionFull,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := decideUpdate(tt.existing, tt.newFps); got != tt.want {
				t.Fatalf("decideUpdate() = %v, want %v", got, tt.want)
			}
		})
	}
}
