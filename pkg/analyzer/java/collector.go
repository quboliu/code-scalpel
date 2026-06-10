package java

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/common"
)

// Analyzer implements the common.Analyzer interface for Java
type Analyzer struct {
	parser *Parser
}

// NewAnalyzer creates a new Java analyzer
func NewAnalyzer() *Analyzer {
	return &Analyzer{
		parser: NewParser(),
	}
}

// Language returns the name of the programming language
func (a *Analyzer) Language() string {
	return "java"
}

// Analyze performs static analysis on Java source code
func (a *Analyzer) Analyze(dir string, pattern string) (*common.AnalysisResult, error) {
	// Find all Java files
	files, err := FindJavaFiles(dir)
	if err != nil {
		return nil, fmt.Errorf("failed to find Java files: %w", err)
	}

	if len(files) == 0 {
		return nil, fmt.Errorf("no Java files found in %s", dir)
	}

	fmt.Fprintf(os.Stderr, "Found %d Java files\n", len(files))

	// Collect all analysis data
	var allClasses []ClassInfo
	var allInterfaces []InterfaceInfo
	var allCalls []CallInfo
	packageMap := make(map[string][]string)

	for _, file := range files {
		tree, content, err := a.parser.ParseFile(file)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Warning: failed to parse %s: %v\n", file, err)
			continue
		}

		// Extract package name
		pkgName := ExtractPackageName(tree, content)
		if pkgName == "" {
			pkgName = "(default)"
		}
		packageMap[pkgName] = append(packageMap[pkgName], file)

		// Extract classes
		classes := ExtractClasses(tree, content, file)
		for i := range classes {
			classes[i].Package = pkgName
		}
		allClasses = append(allClasses, classes...)

		// Extract interfaces
		interfaces := ExtractInterfaces(tree, content, file)
		for i := range interfaces {
			interfaces[i].Package = pkgName
		}
		allInterfaces = append(allInterfaces, interfaces...)

		// Extract method calls
		calls := ExtractMethodCalls(tree, content, file)
		allCalls = append(allCalls, calls...)
	}

	// Convert to common format
	result := a.convertToCommonFormat(packageMap, allClasses, allInterfaces, allCalls)
	result.Language = "java"

	return result, nil
}

// convertToCommonFormat converts Java-specific results to the common format
func (a *Analyzer) convertToCommonFormat(
	packageMap map[string][]string,
	classes []ClassInfo,
	interfaces []InterfaceInfo,
	calls []CallInfo,
) *common.AnalysisResult {
	result := &common.AnalysisResult{
		Packages:  make([]*common.PackageInfo, 0),
		CallGraph: &common.CallGraphInfo{},
	}

	// Create package info
	for pkgName, files := range packageMap {
		pkgInfo := &common.PackageInfo{
			PkgPath:    pkgName,
			Name:       filepath.Base(pkgName),
			Files:      files,
			Structs:    make([]common.TypeInfo, 0),
			Interfaces: make([]common.TypeInfo, 0),
			Functions:  make([]common.FunctionInfo, 0),
		}

		// Add classes (as Structs in common format)
		for i := range classes {
			class := &classes[i]
			if class.Package == pkgName {
				typeInfo := common.TypeInfo{
					Name:     class.Name,
					PkgPath:  pkgName,
					Position: class.Position,
					Methods:  make([]common.FunctionInfo, 0),
				}
				for _, method := range class.Methods {
					typeInfo.Methods = append(typeInfo.Methods, common.FunctionInfo{
						Name:      method.Name,
						Signature: method.Signature,
						Position:  method.Position,
						Receiver:  class.Name,
					})
				}
				pkgInfo.Structs = append(pkgInfo.Structs, typeInfo)
			}
		}

		// Add interfaces
		for i := range interfaces {
			iface := &interfaces[i]
			if iface.Package == pkgName {
				typeInfo := common.TypeInfo{
					Name:     iface.Name,
					PkgPath:  pkgName,
					Position: iface.Position,
					Methods:  make([]common.FunctionInfo, 0),
				}
				for _, method := range iface.Methods {
					typeInfo.Methods = append(typeInfo.Methods, common.FunctionInfo{
						Name:      method.Name,
						Signature: method.Signature,
						Position:  method.Position,
						Receiver:  iface.Name,
					})
				}
				pkgInfo.Interfaces = append(pkgInfo.Interfaces, typeInfo)
			}
		}

		result.Packages = append(result.Packages, pkgInfo)
	}

	// Build call graph
	nodeMap := make(map[string]int)
	nodeID := 0

	// Create nodes for all methods
	for i := range classes {
		class := &classes[i]
		for _, method := range class.Methods {
			key := fmt.Sprintf("%s.%s.%s", class.Package, class.Name, method.Name)
			if _, exists := nodeMap[key]; !exists {
				nodeMap[key] = nodeID
				result.CallGraph.Nodes = append(result.CallGraph.Nodes, common.CallGraphNode{
					ID:       nodeID,
					Function: fmt.Sprintf("%s.%s", class.Name, method.Name),
					Package:  class.Package,
				})
				nodeID++
			}
		}
	}

	// Create edges for method calls
	for _, call := range calls {
		// For now, create edges based on method names (simplified)
		// In a full implementation, we would resolve the actual callee
		targetKey := call.CalleeMethod
		if targetID, exists := nodeMap[targetKey]; exists {
			result.CallGraph.Edges = append(result.CallGraph.Edges, common.CallGraphEdge{
				From:     0, // Would need context to determine actual caller
				To:       targetID,
				Position: call.Position,
			})
		}
	}

	// Calculate statistics
	result.Statistics = common.Statistics{
		NumPackages:   len(result.Packages),
		NumStructs:    len(classes),
		NumInterfaces: len(interfaces),
		NumFunctions:  countMethods(classes, interfaces),
		NumCallEdges:  len(result.CallGraph.Edges),
	}

	return result
}

func countMethods(classes []ClassInfo, interfaces []InterfaceInfo) int {
	count := 0
	for i := range classes {
		count += len(classes[i].Methods)
	}
	for i := range interfaces {
		count += len(interfaces[i].Methods)
	}
	return count
}
