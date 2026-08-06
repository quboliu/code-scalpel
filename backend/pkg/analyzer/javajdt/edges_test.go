package javajdt

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseDocumentSymbolsContainerEdges(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "com", "example", "Sample.java")
	raw := mustMarshalSymbols(t, []lspDocumentSymbol{{
		Name: "UserService",
		Kind: lspKindClass,
		Children: []lspDocumentSymbol{{
			Name: "Helper",
			Kind: lspKindClass,
		}},
	}})

	result, err := parseDocumentSymbols(raw, javaFile, rootDir)
	if err != nil {
		t.Fatalf("parseDocumentSymbols() error = %v", err)
	}
	assertEdge(t, result.Edges, "class:com.example.UserService", "class:com.example.Helper", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertStaticProvenance(t, result.Edges)
}

func TestPackageFileContainsEdge(t *testing.T) {
	edge := staticEdge("pkg:com.example", "file:/workspace/com/example/Sample.java", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	if edge.SourceId != "pkg:com.example" || edge.TargetId != "file:/workspace/com/example/Sample.java" {
		t.Fatalf("package file edge = %#v", edge)
	}
	assertStaticProvenance(t, []*irv1.Edge{edge})
}

func TestParseDocumentSymbolsDefinesEdges(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "com", "example", "Sample.java")
	raw := mustMarshalSymbols(t, []lspDocumentSymbol{
		{
			Name: "UserService",
			Kind: lspKindClass,
			Children: []lspDocumentSymbol{
				{Name: "name", Kind: lspKindField},
				{Name: "save", Kind: lspKindMethod},
			},
		},
		{
			Name: "Repository",
			Kind: lspKindInterface,
			Children: []lspDocumentSymbol{
				{Name: "save", Kind: lspKindMethod},
			},
		},
		{
			Name: "Status",
			Kind: lspKindEnum,
			Children: []lspDocumentSymbol{
				{Name: "ACTIVE", Kind: lspKindEnumMember},
			},
		},
	})

	result, err := parseDocumentSymbols(raw, javaFile, rootDir)
	if err != nil {
		t.Fatalf("parseDocumentSymbols() error = %v", err)
	}
	assertEdge(t, result.Edges, "class:com.example.UserService", "field:class:com.example.UserService.name", irv1.EdgeType_EDGE_TYPE_DEFINES)
	assertEdge(t, result.Edges, "class:com.example.UserService", "method:class:com.example.UserService.save", irv1.EdgeType_EDGE_TYPE_DEFINES)
	assertEdge(t, result.Edges, "iface:com.example.Repository", "method:iface:com.example.Repository.save", irv1.EdgeType_EDGE_TYPE_DEFINES)
	assertEdge(t, result.Edges, "enum:com.example.Status", "const:enum:com.example.Status.ACTIVE", irv1.EdgeType_EDGE_TYPE_DEFINES)
	assertStaticProvenance(t, result.Edges)
}

func TestFileDeclaresTopLevelClass(t *testing.T) {
	fileID := "file:/workspace/com/example/Sample.java"
	classID := "class:com.example.UserService"
	edge := staticEdge(fileID, classID, irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertEdge(t, []*irv1.Edge{edge}, fileID, classID, irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertStaticProvenance(t, []*irv1.Edge{edge})
}

func TestParseImports(t *testing.T) {
	dir := t.TempDir()
	javaFile := filepath.Join(dir, "Sample.java")
	source := `package com.example;

import java.util.List;
import static java.lang.Math.PI;
import java.util.*;

class Sample {}
`
	if err := os.WriteFile(javaFile, []byte(source), 0o600); err != nil {
		t.Fatalf("write java file: %v", err)
	}

	edges, err := parseImports(javaFile, "file:"+javaFile)
	if err != nil {
		t.Fatalf("parseImports() error = %v", err)
	}
	if len(edges) != 3 {
		t.Fatalf("len(edges) = %d, want 3", len(edges))
	}
	assertEdge(t, edges, "file:"+javaFile, "class:java.util.List", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertEdge(t, edges, "file:"+javaFile, "class:java.lang.Math.PI", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertEdge(t, edges, "file:"+javaFile, "pkg:java.util", irv1.EdgeType_EDGE_TYPE_IMPORTS)

	staticEdge := edgeByTarget(edges, "class:java.lang.Math.PI")
	if staticEdge == nil {
		t.Fatalf("missing static import edge")
	}
	if staticEdge.Properties["is_static"] != "true" {
		t.Fatalf("static import is_static = %q, want true", staticEdge.Properties["is_static"])
	}
	wildcardEdge := edgeByTarget(edges, "pkg:java.util")
	if wildcardEdge == nil {
		t.Fatalf("missing wildcard import edge")
	}
	if wildcardEdge.Properties["target_kind"] != "package" {
		t.Fatalf("wildcard target_kind = %q, want package", wildcardEdge.Properties["target_kind"])
	}
	assertStaticProvenance(t, edges)
}

func TestFetchTypeHierarchyImplementsAndExtends(t *testing.T) {
	client, err := lsp.NewClient(writeMockLSPCommand(t), nil)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer func() { _ = client.Close() }()

	node := &irv1.Node{
		Id:            "class:com.example.UserService",
		Type:          irv1.NodeType_NODE_TYPE_CLASS,
		Name:          "UserService",
		QualifiedName: "com.example.UserService",
	}
	edges, err := fetchTypeHierarchy(context.Background(), client, "/workspace/com/example/UserService.java", node, 1, 1)
	if err != nil {
		t.Fatalf("fetchTypeHierarchy() error = %v", err)
	}

	assertEdge(t, edges, "class:com.example.UserService", "iface:com.example.Repository", irv1.EdgeType_EDGE_TYPE_IMPLEMENTS)
	assertEdge(t, edges, "class:com.example.UserService", "class:com.example.BaseService", irv1.EdgeType_EDGE_TYPE_EXTENDS)
	assertStaticProvenance(t, edges)
}

func TestFetchTypeHierarchyInterfaceExtendsInterface(t *testing.T) {
	client, err := lsp.NewClient(writeMockLSPCommand(t), nil)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer func() { _ = client.Close() }()

	node := &irv1.Node{
		Id:            "iface:com.example.Logger",
		Type:          irv1.NodeType_NODE_TYPE_INTERFACE,
		Name:          "Logger",
		QualifiedName: "com.example.Logger",
	}
	edges, err := fetchTypeHierarchy(context.Background(), client, "/workspace/com/example/Logger.java", node, 1, 1)
	if err != nil {
		t.Fatalf("fetchTypeHierarchy() error = %v", err)
	}

	assertEdge(t, edges, "iface:com.example.Logger", "iface:com.example.Repository", irv1.EdgeType_EDGE_TYPE_EXTENDS)
	for _, edge := range edges {
		if edge.Type == irv1.EdgeType_EDGE_TYPE_IMPLEMENTS {
			t.Fatalf("interface source emitted IMPLEMENTS edge: %#v", edge)
		}
	}
	assertStaticProvenance(t, edges)
}

func assertEdge(t *testing.T, edges []*irv1.Edge, sourceID, targetID string, edgeType irv1.EdgeType) {
	t.Helper()
	for _, edge := range edges {
		if edge.SourceId == sourceID && edge.TargetId == targetID && edge.Type == edgeType {
			return
		}
	}
	t.Fatalf("missing edge %s --%s--> %s in %#v", sourceID, edgeType, targetID, edges)
}

func assertStaticProvenance(t *testing.T, edges []*irv1.Edge) {
	t.Helper()
	for i, edge := range edges {
		if edge.Properties["provenance"] != "static" {
			t.Fatalf("edge[%d] provenance = %q, want static: %#v", i, edge.Properties["provenance"], edge)
		}
	}
}

func edgeByTarget(edges []*irv1.Edge, targetID string) *irv1.Edge {
	for _, edge := range edges {
		if edge.TargetId == targetID {
			return edge
		}
	}
	return nil
}
