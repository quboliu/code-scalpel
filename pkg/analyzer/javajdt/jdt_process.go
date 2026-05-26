package javajdt

import (
	"fmt"
	"path/filepath"
	"runtime"
)

const (
	JdtLsVersion = "1.41.0"
	JdtLsDate    = "202502261506"
)

var jdtJvmFlags = []string{
	"-Declipse.application=org.eclipse.jdt.ls.core.id1",
	"-Declipse.product=org.eclipse.jdt.ls.core.product",
	"-Dosgi.bundles.defaultStartLevel=4",
	"-Dlog.level=ALL",
}

func resolveLauncherJar(home string) (string, error) {
	pattern := filepath.Join(home, "plugins", "org.eclipse.equinox.launcher_*.jar")
	matches, err := filepath.Glob(pattern)
	if err != nil {
		return "", fmt.Errorf("glob jdt.ls launcher: %w", err)
	}
	if len(matches) == 0 {
		return "", fmt.Errorf("jdt.ls launcher jar not found in %s", filepath.Join(home, "plugins"))
	}
	return matches[0], nil
}

func resolveConfigDir(home string) string {
	return resolveConfigDirFor(home, runtime.GOOS, runtime.GOARCH)
}

func resolveConfigDirFor(home, goos, goarch string) string {
	switch goos {
	case "linux":
		if goarch == "arm64" {
			return filepath.Join(home, "config_linux_arm")
		}
		return filepath.Join(home, "config_linux")
	case "darwin":
		if goarch == "arm64" {
			return filepath.Join(home, "config_mac_arm")
		}
		return filepath.Join(home, "config_mac")
	case "windows":
		return filepath.Join(home, "config_win")
	default:
		return filepath.Join(home, "config_linux")
	}
}

func buildJdtCommand(cfg JdtConfig) (string, []string, error) {
	cfg = withDefaults(cfg)
	launcher, err := resolveLauncherJar(cfg.JdtLsHome)
	if err != nil {
		return "", nil, err
	}

	args := make([]string, 0, len(jdtJvmFlags)+7)
	args = append(args, jdtJvmFlags...)
	args = append(args,
		"-Xmx"+cfg.HeapMax,
		"-jar", launcher,
		"-configuration", resolveConfigDir(cfg.JdtLsHome),
		"-data", cfg.Workspace,
	)
	return cfg.JavaCmd, args, nil
}
