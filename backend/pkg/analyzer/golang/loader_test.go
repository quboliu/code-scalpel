package golang

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestOfflineGoFlagsUsesVendorWhenAvailable(t *testing.T) {
	root := t.TempDir()
	if got := offlineGoFlags(root); got != "-mod=readonly" {
		t.Fatalf("offlineGoFlags without vendor = %q, want -mod=readonly", got)
	}

	vendorFile := filepath.Join(root, "vendor", "modules.txt")
	if err := os.MkdirAll(filepath.Dir(vendorFile), 0o755); err != nil {
		t.Fatalf("mkdir vendor: %v", err)
	}
	if err := os.WriteFile(vendorFile, []byte("# vendor\n"), 0o644); err != nil {
		t.Fatalf("write vendor modules: %v", err)
	}

	if got := offlineGoFlags(root); got != "-mod=vendor" {
		t.Fatalf("offlineGoFlags with vendor = %q, want -mod=vendor", got)
	}
}

func TestOfflineGoEnvOverridesNetworkAndMutationSettings(t *testing.T) {
	root := t.TempDir()
	env := offlineGoEnv(root, []string{
		"GOTOOLCHAIN=auto",
		"GOFLAGS=-mod=mod",
		"GOWORK=/workspace/go.work",
		"GOPROXY=https://proxy.golang.org",
		"GOSUMDB=sum.golang.org",
		"GOVCS=*:all",
		"GOROOT=/custom/go",
	})

	assertEnvValue(t, env, "GOTOOLCHAIN", "local")
	assertEnvValue(t, env, "GOFLAGS", "-mod=readonly")
	assertEnvValue(t, env, "GOWORK", "off")
	assertEnvValue(t, env, "GOPROXY", "off")
	assertEnvValue(t, env, "GOSUMDB", "off")
	assertEnvValue(t, env, "GOVCS", "*:off")
	assertEnvValue(t, env, "GOROOT", "/custom/go")
}

func assertEnvValue(t *testing.T, env []string, key, want string) {
	t.Helper()
	prefix := key + "="
	for _, entry := range env {
		if strings.HasPrefix(entry, prefix) {
			if got := strings.TrimPrefix(entry, prefix); got != want {
				t.Fatalf("%s = %q, want %q", key, got, want)
			}
			return
		}
	}
	t.Fatalf("%s not found in env", key)
}
