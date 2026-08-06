package doccreation

import (
	"errors"
	"testing"

	"github.com/google/uuid"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
)

func TestToSpacePublishGeneratedMarkdownRequestPreservesFields(t *testing.T) {
	sessionID := uuid.New()
	metadata := map[string]any{"source": "workbench_doc"}

	got := toSpacePublishGeneratedMarkdownRequest(PublishGeneratedMarkdownRequest{
		Path:            "docs/report.md",
		Content:         "# Report",
		Visibility:      "private",
		ChangeSummary:   "从 Workbench Doc 发布：Report",
		Overwrite:       true,
		SourceSessionID: &sessionID,
		Metadata:        metadata,
	})

	if got.Path != "docs/report.md" || got.Content != "# Report" || got.Visibility != "private" {
		t.Fatalf("basic fields not preserved: %+v", got)
	}
	if got.ChangeSummary != "从 Workbench Doc 发布：Report" || !got.Overwrite {
		t.Fatalf("write fields not preserved: %+v", got)
	}
	if got.SourceSessionID == nil || *got.SourceSessionID != sessionID {
		t.Fatalf("source session = %v, want %s", got.SourceSessionID, sessionID)
	}
	if got.Metadata["source"] != "workbench_doc" {
		t.Fatalf("metadata = %+v", got.Metadata)
	}
}

func TestMapSpacePublishErrorPreservesDocCreationErrorSemantics(t *testing.T) {
	tests := []struct {
		name string
		err  error
		want error
	}{
		{name: "item exists", err: spaceapi.ErrItemAlreadyExists, want: ErrSpacePublishConflict},
		{name: "target exists", err: spaceapi.ErrSpaceTargetExists, want: ErrSpacePublishConflict},
		{name: "revision conflict", err: spaceapi.ErrRevisionConflict, want: ErrSpacePublishConflict},
		{name: "project missing", err: spaceapi.ErrProjectNotFound, want: ErrProjectNotFound},
		{name: "not authorized", err: spaceapi.ErrNotAuthorized, want: ErrProjectNotFound},
		{name: "invalid path", err: spaceapi.ErrInvalidPath, want: ErrInvalidRequest},
		{name: "unsupported content", err: spaceapi.ErrUnsupportedContent, want: ErrInvalidRequest},
		{name: "upload too large", err: spaceapi.ErrUploadTooLarge, want: ErrInvalidRequest},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := mapSpacePublishError(tt.err); !errors.Is(got, tt.want) {
				t.Fatalf("mapSpacePublishError(%v) = %v, want %v", tt.err, got, tt.want)
			}
		})
	}
}

func TestMapSpacePublishErrorKeepsUnknownErrors(t *testing.T) {
	err := errors.New("database unavailable")
	if got := mapSpacePublishError(err); got != err {
		t.Fatalf("mapSpacePublishError unknown = %v, want original error", got)
	}
}
