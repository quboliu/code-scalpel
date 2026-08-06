package golang

import (
	"testing"
)

func TestParseLocation(t *testing.T) {
	tests := []struct {
		name       string
		input      string
		wantNil    bool
		wantFile   string
		wantLine   int32
		wantColumn int32
	}{
		{
			name:    "empty string returns nil",
			input:   "",
			wantNil: true,
		},
		{
			name:       "full position file:line:col",
			input:      "/home/user/project/main.go:42:15",
			wantFile:   "/home/user/project/main.go",
			wantLine:   42,
			wantColumn: 15,
		},
		{
			name:       "position without column file:line",
			input:      "main.go:10",
			wantFile:   "main.go",
			wantLine:   10,
			wantColumn: 0,
		},
		{
			name:       "relative path",
			input:      "pkg/foo/bar.go:100:3",
			wantFile:   "pkg/foo/bar.go",
			wantLine:   100,
			wantColumn: 3,
		},
		{
			name:       "file only (no line or column)",
			input:      "main.go",
			wantFile:   "main.go",
			wantLine:   0,
			wantColumn: 0,
		},
		{
			name:       "line 1 column 1",
			input:      "a.go:1:1",
			wantFile:   "a.go",
			wantLine:   1,
			wantColumn: 1,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			loc := parseLocation(tt.input)
			if tt.wantNil {
				if loc != nil {
					t.Fatalf("expected nil, got %+v", loc)
				}
				return
			}
			if loc == nil {
				t.Fatal("expected non-nil Location")
			}
			if loc.FilePath != tt.wantFile {
				t.Errorf("FilePath = %q, want %q", loc.FilePath, tt.wantFile)
			}
			if loc.StartLine != tt.wantLine {
				t.Errorf("StartLine = %d, want %d", loc.StartLine, tt.wantLine)
			}
			if loc.StartColumn != tt.wantColumn {
				t.Errorf("StartColumn = %d, want %d", loc.StartColumn, tt.wantColumn)
			}
		})
	}
}
