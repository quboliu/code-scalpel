package rustanalyzer

import (
	"fmt"
	"io/fs"
	"path/filepath"
)

var skippedRustDirs = map[string]bool{
	".cargo":         true,
	".git":           true,
	".idea":          true,
	".rust-analyzer": true,
	".vscode":        true,
	"node_modules":   true,
	"target":         true,
}

// walkRustFiles finds all Rust source files under rootDir and skips generated/cache directories.
func walkRustFiles(rootDir string) ([]string, error) {
	var files []string
	err := filepath.WalkDir(rootDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if path != rootDir && skippedRustDirs[d.Name()] {
				return filepath.SkipDir
			}
			return nil
		}
		if filepath.Ext(path) == ".rs" {
			abs, err := filepath.Abs(path)
			if err != nil {
				return fmt.Errorf("resolve rust file %s: %w", path, err)
			}
			files = append(files, abs)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("walk rust files under %s: %w", rootDir, err)
	}
	return files, nil
}
