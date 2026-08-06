package golang

import (
	"testing"
)

func TestShouldFilterPkg(t *testing.T) {
	tests := []struct {
		name     string
		prefixes []string
		pkgPath  string
		want     bool
	}{
		{
			name:     "no prefixes — nothing filtered",
			prefixes: nil,
			pkgPath:  "runtime",
			want:     false,
		},
		{
			name:     "matches runtime prefix",
			prefixes: StdlibPrefixes,
			pkgPath:  "runtime/internal/atomic",
			want:     true,
		},
		{
			name:     "matches fmt prefix",
			prefixes: StdlibPrefixes,
			pkgPath:  "fmt",
			want:     true,
		},
		{
			name:     "user package not filtered",
			prefixes: StdlibPrefixes,
			pkgPath:  "github.com/user/project/pkg/foo",
			want:     false,
		},
		{
			name:     "custom prefix",
			prefixes: []string{"vendor/"},
			pkgPath:  "vendor/github.com/lib/pq",
			want:     true,
		},
		{
			name:     "empty pkg path",
			prefixes: StdlibPrefixes,
			pkgPath:  "",
			want:     false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := &Collector{filterPrefixes: tt.prefixes}
			if got := c.shouldFilterPkg(tt.pkgPath); got != tt.want {
				t.Errorf("shouldFilterPkg(%q) = %v, want %v", tt.pkgPath, got, tt.want)
			}
		})
	}
}
