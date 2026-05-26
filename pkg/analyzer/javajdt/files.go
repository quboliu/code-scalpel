package javajdt

import (
	"fmt"
	"io/fs"
	"path/filepath"
)

var skippedJavaDirs = map[string]bool{
	".git":         true,
	".gradle":      true,
	".idea":        true,
	"build":        true,
	"node_modules": true,
	"target":       true,
}

// walkJavaFiles finds all Java source files under rootDir and skips generated/cache directories.
func walkJavaFiles(rootDir string) ([]string, error) {
	var files []string
	err := filepath.WalkDir(rootDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if path != rootDir && skippedJavaDirs[d.Name()] {
				return filepath.SkipDir
			}
			return nil
		}
		if filepath.Ext(path) == ".java" {
			abs, err := filepath.Abs(path)
			if err != nil {
				return fmt.Errorf("resolve java file %s: %w", path, err)
			}
			files = append(files, abs)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("walk java files under %s: %w", rootDir, err)
	}
	return files, nil
}
