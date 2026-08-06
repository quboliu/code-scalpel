package java

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	sitter "github.com/smacker/go-tree-sitter"
	"github.com/smacker/go-tree-sitter/java"
)

// Parser wraps tree-sitter for Java parsing
type Parser struct {
	parser *sitter.Parser
}

// NewParser creates a new Java parser
func NewParser() *Parser {
	parser := sitter.NewParser()
	parser.SetLanguage(java.GetLanguage())
	return &Parser{parser: parser}
}

// ParseFile parses a single Java file and returns the syntax tree
func (p *Parser) ParseFile(filePath string) (*sitter.Tree, []byte, error) {
	content, err := os.ReadFile(filePath)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to read file %s: %w", filePath, err)
	}

	tree, err := p.parser.ParseCtx(context.Background(), nil, content)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to parse file %s: %w", filePath, err)
	}

	return tree, content, nil
}

// FindJavaFiles finds all .java files in the given directory
func FindJavaFiles(dir string) ([]string, error) {
	var files []string
	err := filepath.Walk(dir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		if !info.IsDir() && strings.HasSuffix(path, ".java") {
			files = append(files, path)
		}
		return nil
	})
	return files, err
}

// ExtractPackageName extracts the package name from a parsed Java file
func ExtractPackageName(tree *sitter.Tree, content []byte) string {
	root := tree.RootNode()
	for i := 0; i < int(root.ChildCount()); i++ {
		child := root.Child(i)
		if child.Type() == "package_declaration" {
			// Find the scoped_identifier or identifier inside
			for j := 0; j < int(child.ChildCount()); j++ {
				node := child.Child(j)
				if node.Type() == "scoped_identifier" || node.Type() == "identifier" {
					return node.Content(content)
				}
			}
		}
	}
	return ""
}

// ExtractClasses extracts all class declarations from a parsed Java file
func ExtractClasses(tree *sitter.Tree, content []byte, filePath string) []ClassInfo {
	var classes []ClassInfo
	root := tree.RootNode()

	// Walk the tree to find class declarations
	walkTree(root, func(node *sitter.Node) bool {
		if node.Type() == "class_declaration" {
			class := extractClassInfo(node, content, filePath)
			classes = append(classes, class)
		}
		return true
	})

	return classes
}

// ExtractInterfaces extracts all interface declarations from a parsed Java file
func ExtractInterfaces(tree *sitter.Tree, content []byte, filePath string) []InterfaceInfo {
	var interfaces []InterfaceInfo
	root := tree.RootNode()

	walkTree(root, func(node *sitter.Node) bool {
		if node.Type() == "interface_declaration" {
			iface := extractInterfaceInfo(node, content, filePath)
			interfaces = append(interfaces, iface)
		}
		return true
	})

	return interfaces
}

// ExtractMethodCalls extracts method invocations from a parsed Java file
func ExtractMethodCalls(tree *sitter.Tree, content []byte, filePath string) []CallInfo {
	var calls []CallInfo
	root := tree.RootNode()

	walkTree(root, func(node *sitter.Node) bool {
		if node.Type() == "method_invocation" {
			call := extractCallInfo(node, content, filePath)
			if call.CalleeMethod != "" {
				calls = append(calls, call)
			}
		}
		return true
	})

	return calls
}

// walkTree performs a depth-first traversal of the syntax tree
func walkTree(node *sitter.Node, fn func(*sitter.Node) bool) {
	if !fn(node) {
		return
	}
	for i := 0; i < int(node.ChildCount()); i++ {
		walkTree(node.Child(i), fn)
	}
}

// extractClassInfo extracts class information from a class_declaration node
func extractClassInfo(node *sitter.Node, content []byte, filePath string) ClassInfo {
	class := ClassInfo{
		File:     filePath,
		Position: fmt.Sprintf("%s:%d:%d", filePath, node.StartPoint().Row+1, node.StartPoint().Column+1),
	}

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "modifiers":
			class.Modifiers = extractModifiers(child, content)
		case "identifier":
			class.Name = child.Content(content)
		case "superclass":
			class.SuperClass = extractSuperclass(child, content)
		case "super_interfaces":
			class.Interfaces = extractInterfaces_impl(child, content)
		case "class_body":
			class.Fields, class.Methods = extractClassBody(child, content, filePath)
		}
	}

	return class
}

// extractInterfaceInfo extracts interface information from an interface_declaration node
func extractInterfaceInfo(node *sitter.Node, content []byte, filePath string) InterfaceInfo {
	iface := InterfaceInfo{
		File:     filePath,
		Position: fmt.Sprintf("%s:%d:%d", filePath, node.StartPoint().Row+1, node.StartPoint().Column+1),
	}

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "modifiers":
			iface.Modifiers = extractModifiers(child, content)
		case "identifier":
			iface.Name = child.Content(content)
		case "extends_interfaces":
			iface.Extends = extractExtendsInterfaces(child, content)
		case "interface_body":
			iface.Methods = extractInterfaceBody(child, content, filePath)
		}
	}

	return iface
}

// extractCallInfo extracts call information from a method_invocation node
func extractCallInfo(node *sitter.Node, content []byte, filePath string) CallInfo {
	call := CallInfo{
		Position: fmt.Sprintf("%s:%d:%d", filePath, node.StartPoint().Row+1, node.StartPoint().Column+1),
	}

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "identifier":
			call.CalleeMethod = child.Content(content)
		case "field_access":
			// Handle chained calls like obj.method()
			call.CalleeClass = extractFieldAccessObject(child, content)
		}
	}

	return call
}

// Helper functions

func extractModifiers(node *sitter.Node, content []byte) []string {
	var modifiers []string
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		modifiers = append(modifiers, child.Content(content))
	}
	return modifiers
}

func extractSuperclass(node *sitter.Node, content []byte) string {
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		if child.Type() == "type_identifier" || child.Type() == "scoped_type_identifier" {
			return child.Content(content)
		}
	}
	return ""
}

func extractInterfaces_impl(node *sitter.Node, content []byte) []string {
	var interfaces []string
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		if child.Type() == "type_identifier" || child.Type() == "scoped_type_identifier" {
			interfaces = append(interfaces, child.Content(content))
		}
	}
	return interfaces
}

func extractExtendsInterfaces(node *sitter.Node, content []byte) []string {
	var extends []string
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		if child.Type() == "type_identifier" || child.Type() == "scoped_type_identifier" {
			extends = append(extends, child.Content(content))
		}
	}
	return extends
}

func extractClassBody(node *sitter.Node, content []byte, filePath string) ([]FieldInfo, []MethodInfo) {
	var fields []FieldInfo
	var methods []MethodInfo

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "field_declaration":
			field := extractFieldInfo(child, content, filePath)
			fields = append(fields, field)
		case "method_declaration":
			method := extractMethodInfo(child, content, filePath)
			methods = append(methods, method)
		case "constructor_declaration":
			method := extractConstructorInfo(child, content, filePath)
			methods = append(methods, method)
		}
	}

	return fields, methods
}

func extractInterfaceBody(node *sitter.Node, content []byte, filePath string) []MethodInfo {
	var methods []MethodInfo

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		if child.Type() == "method_declaration" {
			method := extractMethodInfo(child, content, filePath)
			methods = append(methods, method)
		}
	}

	return methods
}

func extractFieldInfo(node *sitter.Node, content []byte, filePath string) FieldInfo {
	field := FieldInfo{
		Position: fmt.Sprintf("%s:%d:%d", filePath, node.StartPoint().Row+1, node.StartPoint().Column+1),
	}

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "modifiers":
			field.Modifiers = extractModifiers(child, content)
		case "type_identifier", "integral_type", "floating_point_type", "boolean_type", "void_type", "array_type", "generic_type":
			field.Type = child.Content(content)
		case "variable_declarator":
			for j := 0; j < int(child.ChildCount()); j++ {
				if child.Child(j).Type() == "identifier" {
					field.Name = child.Child(j).Content(content)
					break
				}
			}
		}
	}

	return field
}

func extractMethodInfo(node *sitter.Node, content []byte, filePath string) MethodInfo {
	method := MethodInfo{
		Position: fmt.Sprintf("%s:%d:%d", filePath, node.StartPoint().Row+1, node.StartPoint().Column+1),
	}

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "modifiers":
			method.Modifiers = extractModifiers(child, content)
		case "type_identifier", "integral_type", "floating_point_type", "boolean_type", "void_type", "array_type", "generic_type":
			method.ReturnType = child.Content(content)
		case "identifier":
			method.Name = child.Content(content)
		case "formal_parameters":
			method.Parameters = extractParameters(child, content)
		}
	}

	// Build signature
	var params []string
	for _, p := range method.Parameters {
		params = append(params, p.Type+" "+p.Name)
	}
	method.Signature = fmt.Sprintf("%s(%s)", method.Name, strings.Join(params, ", "))

	return method
}

func extractConstructorInfo(node *sitter.Node, content []byte, filePath string) MethodInfo {
	method := MethodInfo{
		Position:   fmt.Sprintf("%s:%d:%d", filePath, node.StartPoint().Row+1, node.StartPoint().Column+1),
		ReturnType: "<init>",
	}

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		switch child.Type() {
		case "modifiers":
			method.Modifiers = extractModifiers(child, content)
		case "identifier":
			method.Name = child.Content(content)
		case "formal_parameters":
			method.Parameters = extractParameters(child, content)
		}
	}

	var params []string
	for _, p := range method.Parameters {
		params = append(params, p.Type+" "+p.Name)
	}
	method.Signature = fmt.Sprintf("%s(%s)", method.Name, strings.Join(params, ", "))

	return method
}

func extractParameters(node *sitter.Node, content []byte) []ParameterInfo {
	var params []ParameterInfo

	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		if child.Type() == "formal_parameter" {
			param := ParameterInfo{}
			for j := 0; j < int(child.ChildCount()); j++ {
				grandchild := child.Child(j)
				switch grandchild.Type() {
				case "type_identifier", "integral_type", "floating_point_type", "boolean_type", "array_type", "generic_type":
					param.Type = grandchild.Content(content)
				case "identifier":
					param.Name = grandchild.Content(content)
				}
			}
			params = append(params, param)
		}
	}

	return params
}

func extractFieldAccessObject(node *sitter.Node, content []byte) string {
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(i)
		if child.Type() == "identifier" {
			return child.Content(content)
		}
	}
	return ""
}
