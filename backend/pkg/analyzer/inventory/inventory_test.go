package inventory

import (
	"os"
	"path/filepath"
	"testing"
)

func TestScanMixedLanguagePrimary(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "cmd/app/main.go", "package main\nfunc main() {}\n")
	writeInventoryFile(t, root, "pkg/lib/lib.go", "package lib\n")
	writeInventoryFile(t, root, "scripts/tool.py", "print('hi')\n")

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "go" {
		t.Fatalf("PrimaryLanguage = %q, want go", report.PrimaryLanguage)
	}
	goStats := report.Languages["go"]
	if goStats == nil {
		t.Fatal("missing go stats")
	}
	if goStats.Files != 2 {
		t.Fatalf("go Files = %d, want 2", goStats.Files)
	}
	if goStats.LOC != 3 {
		t.Fatalf("go LOC = %d, want 3", goStats.LOC)
	}
	if goStats.Bytes == 0 {
		t.Fatal("go Bytes = 0, want positive")
	}
	if goStats.Extensions[".go"] != 2 {
		t.Fatalf("go .go extension count = %d, want 2", goStats.Extensions[".go"])
	}
	if !containsString(goStats.Roots, "cmd") || !containsString(goStats.Roots, "pkg") {
		t.Fatalf("go Roots = %+v, want cmd and pkg", goStats.Roots)
	}
}

func TestScanManifestWeighting(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "go.mod", "module example.com/demo\n")
	writeInventoryFile(t, root, "tool.py", "print('manifest should win')\n")

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "go" {
		t.Fatalf("PrimaryLanguage = %q, want go", report.PrimaryLanguage)
	}
	goStats := report.Languages["go"]
	if goStats == nil {
		t.Fatal("missing go stats")
	}
	if len(goStats.ManifestSignals) != 1 {
		t.Fatalf("go ManifestSignals = %+v, want one signal", goStats.ManifestSignals)
	}
	if goStats.ManifestSignals[0].Name != "go.mod" {
		t.Fatalf("manifest signal = %+v, want go.mod", goStats.ManifestSignals[0])
	}
}

func TestScanSkipsGeneratedAndDependencyDirs(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "node_modules/pkg/index.js", "console.log('skip')\n")
	writeInventoryFile(t, root, "vendor/lib/tool.py", "print('skip')\n")
	writeInventoryFile(t, root, ".git/hooks/pre-commit", "#!/bin/sh\necho skip\n")
	writeInventoryFile(t, root, "src/main.rs", "fn main() {}\n")

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "rust" {
		t.Fatalf("PrimaryLanguage = %q, want rust", report.PrimaryLanguage)
	}
	if report.Languages["javascript"] != nil {
		t.Fatalf("javascript stats should be skipped: %+v", report.Languages["javascript"])
	}
	if report.Languages["python"] != nil {
		t.Fatalf("python stats should be skipped: %+v", report.Languages["python"])
	}
	if report.Languages["shell"] != nil {
		t.Fatalf("shell stats under .git should be skipped: %+v", report.Languages["shell"])
	}
}

func TestScanHeaderOnlyCppByContent(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "ThreadPool.h", `#pragma once
#include <future>
#include <mutex>
#include <queue>
#include <thread>
#include <vector>

class ThreadPool {
public:
    template<class F>
    auto enqueue(F&& f) -> std::future<int>;
};
`)

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "cpp" {
		t.Fatalf("PrimaryLanguage = %q, want cpp", report.PrimaryLanguage)
	}
	if report.Languages["c"] != nil {
		t.Fatalf("C stats should not receive C++ header: %+v", report.Languages["c"])
	}
}

func TestScanCHeaderStaysC(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "include/status.h", `#ifndef STATUS_H
#define STATUS_H
typedef struct status {
    int code;
} status_t;
int status_code(status_t *status);
#endif
`)
	writeInventoryFile(t, root, "src/status.c", `#include "status.h"
int status_code(status_t *status) { return status->code; }
`)

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "c" {
		t.Fatalf("PrimaryLanguage = %q, want c", report.PrimaryLanguage)
	}
	if report.Languages["cpp"] != nil {
		t.Fatalf("C++ stats should not receive C header: %+v", report.Languages["cpp"])
	}
}

func TestScanUnsupportedPrimaryIsNotMisclassifiedAsSupported(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "Gemfile", "source 'https://rubygems.org'\n")
	writeInventoryFile(t, root, "lib/app.rb", "puts 'ruby'\n")

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "ruby" {
		t.Fatalf("PrimaryLanguage = %q, want ruby", report.PrimaryLanguage)
	}
	if report.Languages["python"] != nil || report.Languages["java"] != nil {
		t.Fatalf("unsupported ruby repo was misclassified: %+v", report.Languages)
	}
}

func TestScanShebangDetectsExtensionlessScript(t *testing.T) {
	root := t.TempDir()
	writeInventoryFile(t, root, "bin/run", "#!/usr/bin/env bash\necho hi\n")

	report, err := Scan(root)
	if err != nil {
		t.Fatalf("Scan() error = %v", err)
	}
	if report.PrimaryLanguage != "shell" {
		t.Fatalf("PrimaryLanguage = %q, want shell", report.PrimaryLanguage)
	}
	shellStats := report.Languages["shell"]
	if shellStats == nil || shellStats.Extensions["<none>"] != 1 {
		t.Fatalf("shell stats = %+v, want one extensionless file", shellStats)
	}
}

func writeInventoryFile(t *testing.T, root, relPath, content string) {
	t.Helper()
	path := filepath.Join(root, relPath)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", filepath.Dir(path), err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write %s: %v", relPath, err)
	}
}

func containsString(values []string, want string) bool {
	for _, value := range values {
		if value == want {
			return true
		}
	}
	return false
}
