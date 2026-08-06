// Package java provides Java source code analysis capabilities.
// It uses tree-sitter for parsing Java source code to extract
// class definitions, method signatures, and call relationships.
package java

// ClassInfo contains information about a Java class
type ClassInfo struct {
	Name       string
	Package    string
	File       string
	Position   string
	Modifiers  []string // public, private, protected, abstract, final, static
	SuperClass string
	Interfaces []string
	Fields     []FieldInfo
	Methods    []MethodInfo
}

// InterfaceInfo contains information about a Java interface
type InterfaceInfo struct {
	Name      string
	Package   string
	File      string
	Position  string
	Modifiers []string
	Extends   []string
	Methods   []MethodInfo
}

// FieldInfo contains information about a class field
type FieldInfo struct {
	Name      string
	Type      string
	Modifiers []string
	Position  string
}

// MethodInfo contains information about a method
type MethodInfo struct {
	Name       string
	Signature  string
	ReturnType string
	Parameters []ParameterInfo
	Modifiers  []string
	Position   string
}

// ParameterInfo contains information about a method parameter
type ParameterInfo struct {
	Name string
	Type string
}

// CallInfo represents a method call
type CallInfo struct {
	CallerClass  string
	CallerMethod string
	CalleeClass  string
	CalleeMethod string
	Position     string
}

// JavaAnalysisResult contains Java-specific analysis results
type JavaAnalysisResult struct {
	Packages   []PackageInfo
	Classes    []ClassInfo
	Interfaces []InterfaceInfo
	Calls      []CallInfo
	Statistics JavaStatistics
}

// PackageInfo contains information about a Java package
type PackageInfo struct {
	Name  string
	Files []string
}

// JavaStatistics contains analysis statistics
type JavaStatistics struct {
	NumPackages   int
	NumClasses    int
	NumInterfaces int
	NumMethods    int
	NumFields     int
	NumCalls      int
}
