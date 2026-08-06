// Package common provides shared types and interfaces for all language analyzers.
// This ensures consistent output format across Go, Java, Python and other language analyzers.
package common

// AnalysisResult is the unified analysis result format for all languages
type AnalysisResult struct {
	Language   string
	Packages   []*PackageInfo
	CallGraph  *CallGraphInfo
	Statistics Statistics
}

// PackageInfo contains information about a single package/module
type PackageInfo struct {
	PkgPath    string
	Name       string
	Files      []string
	Structs    []TypeInfo
	Interfaces []TypeInfo
	Functions  []FunctionInfo
}

// TypeInfo contains information about a type (struct, class, interface)
type TypeInfo struct {
	Name     string
	PkgPath  string
	Position string
	Methods  []FunctionInfo
}

// FunctionInfo contains information about a function or method
type FunctionInfo struct {
	Name      string
	Signature string
	Position  string
	Receiver  string // For methods
}

// CallGraphInfo contains call graph information
type CallGraphInfo struct {
	Nodes []CallGraphNode
	Edges []CallGraphEdge
}

// CallGraphNode represents a node in the call graph
type CallGraphNode struct {
	ID       int
	Function string
	Package  string
}

// CallGraphEdge represents an edge in the call graph
type CallGraphEdge struct {
	From     int
	To       int
	Position string
}

// Statistics contains overall analysis statistics
type Statistics struct {
	NumPackages   int
	NumStructs    int
	NumInterfaces int
	NumFunctions  int
	NumCallEdges  int
}

// Analyzer is the interface that all language analyzers must implement
type Analyzer interface {
	// Analyze performs static analysis on the source code in the given directory
	Analyze(dir string, pattern string) (*AnalysisResult, error)
	// Language returns the name of the programming language this analyzer supports
	Language() string
}
