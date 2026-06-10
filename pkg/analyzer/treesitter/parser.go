// Package treesitter provides tree-sitter based code analyzers for multiple languages.
package treesitter

import (
	"context"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	sitter "github.com/tree-sitter/go-tree-sitter"
)

// Parser wraps tree-sitter parsing functionality.
type Parser struct {
	parser *sitter.Parser
	lang   *sitter.Language
}

// NewParser creates a new tree-sitter parser for the given language.
func NewParser(lang *sitter.Language) *Parser {
	parser := sitter.NewParser()
	if err := parser.SetLanguage(lang); err != nil {
		panic(fmt.Sprintf("set tree-sitter language: %v", err))
	}
	return &Parser{
		parser: parser,
		lang:   lang,
	}
}

// ParseFile parses a single file and returns its AST.
func (p *Parser) ParseFile(ctx context.Context, filePath string) (*sitter.Tree, []byte, error) {
	content, err := os.ReadFile(filePath)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to read file: %w", err)
	}

	tree := p.parser.Parse(content, nil)
	if tree == nil {
		return nil, nil, fmt.Errorf("failed to parse file")
	}

	return tree, content, nil
}

// WalkFiles walks all files in rootDir matching the given extensions.
func WalkFiles(rootDir string, extensions []string) ([]string, error) {
	var files []string
	extMap := make(map[string]bool)
	for _, ext := range extensions {
		extMap[ext] = true
	}

	err := filepath.WalkDir(rootDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}

		// Skip hidden directories and common non-source directories
		if d.IsDir() {
			name := d.Name()
			if strings.HasPrefix(name, ".") || name == "node_modules" || name == "vendor" || name == "__pycache__" || name == "target" {
				return filepath.SkipDir
			}
			return nil
		}

		ext := filepath.Ext(path)
		if extMap[ext] {
			files = append(files, path)
		}
		return nil
	})

	return files, err
}

// BaseAnalyzer provides common functionality for tree-sitter based analyzers.
type BaseAnalyzer struct {
	language   string
	extensions []string
	parser     *Parser
}

// Language returns the language identifier.
func (a *BaseAnalyzer) Language() string {
	return a.language
}

// SupportedExtensions returns file extensions this analyzer handles.
func (a *BaseAnalyzer) SupportedExtensions() []string {
	return a.extensions
}

// CreateNode creates an IR node with common fields.
func CreateNode(nodeType irv1.NodeType, id, name, qualifiedName, filePath string, startLine, endLine int32) *irv1.Node {
	return &irv1.Node{
		Id:            id,
		Type:          nodeType,
		Name:          name,
		QualifiedName: qualifiedName,
		Location: &irv1.Location{
			FilePath:  filePath,
			StartLine: startLine,
			EndLine:   endLine,
		},
		Properties: make(map[string]string),
	}
}

// CreateEdge creates an IR edge.
func CreateEdge(edgeType irv1.EdgeType, sourceID, targetID string) *irv1.Edge {
	return &irv1.Edge{
		SourceId: sourceID,
		TargetId: targetID,
		Type:     edgeType,
	}
}

// GetNodeText extracts text from a node.
func GetNodeText(node *sitter.Node, content []byte) string {
	start := node.StartByte()
	end := node.EndByte()
	return string(content[start:end])
}

// FindChildByType finds the first child node of the given type.
func FindChildByType(node *sitter.Node, nodeType string) *sitter.Node {
	for i := uint(0); i < node.ChildCount(); i++ {
		child := node.Child(i)
		if child != nil && child.Kind() == nodeType {
			return child
		}
	}
	return nil
}

// FindChildrenByType finds all children of the given type.
func FindChildrenByType(node *sitter.Node, nodeType string) []*sitter.Node {
	var children []*sitter.Node
	for i := uint(0); i < node.ChildCount(); i++ {
		child := node.Child(i)
		if child != nil && child.Kind() == nodeType {
			children = append(children, child)
		}
	}
	return children
}
