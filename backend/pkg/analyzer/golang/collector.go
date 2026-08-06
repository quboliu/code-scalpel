package golang

import (
	"go/token"
	"go/types"
	"strings"

	"golang.org/x/tools/go/callgraph"
	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"
)

// AnalysisResult contains the complete analysis results
type AnalysisResult struct {
	Packages   []*PackageInfo
	CallGraph  *CallGraphInfo
	Statistics Statistics
}

// PackageInfo contains information about a single package
type PackageInfo struct {
	PkgPath     string
	Name        string
	Files       []string
	Structs     []TypeInfo
	Interfaces  []TypeInfo
	NamedTypes  []NamedTypeInfo
	TypeAliases []TypeAliasInfo
	Functions   []FunctionInfo
	Variables   []VariableInfo
	Constants   []ConstantInfo
	Imports     []ImportInfo
}

// NamedTypeInfo contains information about a named type definition (type X int).
type NamedTypeInfo struct {
	Name           string
	PkgPath        string
	Position       string
	Exported       bool
	UnderlyingKind string // e.g. "basic", "slice", "map", "chan", "func", "array", "pointer"
	UnderlyingType string // e.g. "int", "[]byte", "map[string]int"
	Methods        []FunctionInfo
}

// TypeAliasInfo contains information about a type alias (type X = Y).
type TypeAliasInfo struct {
	Name       string
	PkgPath    string
	Position   string
	Exported   bool
	TargetType string // the aliased type's string representation
}

// VariableInfo contains information about a package-level variable
type VariableInfo struct {
	Name     string
	TypeName string
	Position string
	Exported bool
}

// ConstantInfo contains information about a constant
type ConstantInfo struct {
	Name     string
	TypeName string
	Value    string
	Position string
	Exported bool
}

// ImportInfo contains information about a package import
type ImportInfo struct {
	Path  string
	Alias string
}

// FieldInfo contains information about a struct field
type FieldInfo struct {
	Name     string
	TypeName string
	Position string
	Embedded bool
	Exported bool
	Tag      string
}

// TypeInfo contains information about a type
type TypeInfo struct {
	Name     string
	PkgPath  string
	Position string
	Methods  []FunctionInfo
	Fields   []FieldInfo
}

// ParamInfo contains information about a function parameter or result.
type ParamInfo struct {
	Name     string
	TypeName string
	Index    int
}

// FunctionInfo contains information about a function
type FunctionInfo struct {
	Name                 string
	Signature            string
	Position             string
	Receiver             string // For methods
	Params               []ParamInfo
	Results              []ParamInfo
	Variadic             bool
	Promoted             bool
	PromotedFrom         string
	PromotedFromID       string
	PromotedFromPosition string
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
	Name     string
	Receiver string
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

// Collector collects analysis data from packages, SSA, and call graph
type Collector struct {
	pkgs           []*packages.Package
	prog           *ssa.Program
	cg             *callgraph.Graph
	fset           *token.FileSet
	filterPrefixes []string
}

// CollectorOption configures optional Collector behavior.
type CollectorOption func(*Collector)

// WithFilterPrefixes filters out call graph nodes whose package path starts with
// any of the given prefixes (e.g. "runtime", "fmt", "sync").
func WithFilterPrefixes(prefixes []string) CollectorOption {
	return func(c *Collector) { c.filterPrefixes = prefixes }
}

// StdlibPrefixes is a predefined list of Go standard library top-level package
// prefixes commonly filtered out to reduce call graph noise.
var StdlibPrefixes = []string{
	"runtime", "reflect", "fmt", "sync", "syscall",
	"os", "io", "strings", "strconv", "bytes", "bufio",
	"net", "math", "sort", "encoding", "errors", "log",
	"context", "time", "path", "unicode", "regexp", "hash",
	"crypto", "compress", "archive", "database", "debug",
	"go/", "internal/", "testing",
}

// NewCollector creates a new data collector
func NewCollector(pkgs []*packages.Package, prog *ssa.Program, cg *callgraph.Graph, opts ...CollectorOption) *Collector {
	// Extract file set from the first package
	var fset *token.FileSet
	if len(pkgs) > 0 {
		fset = pkgs[0].Fset
	} else {
		fset = token.NewFileSet()
	}

	c := &Collector{
		pkgs: pkgs,
		prog: prog,
		cg:   cg,
		fset: fset,
	}
	for _, opt := range opts {
		opt(c)
	}
	return c
}

// shouldFilterPkg returns true if the package path should be excluded.
func (c *Collector) shouldFilterPkg(pkgPath string) bool {
	if len(c.filterPrefixes) == 0 {
		return false
	}
	for _, prefix := range c.filterPrefixes {
		if strings.HasPrefix(pkgPath, prefix) {
			return true
		}
	}
	return false
}

// Collect performs data collection and returns the analysis result
func (c *Collector) Collect() *AnalysisResult {
	result := &AnalysisResult{
		Packages: make([]*PackageInfo, 0),
	}

	// Collect package information
	for _, pkg := range c.pkgs {
		pkgInfo := c.collectPackageInfo(pkg)
		result.Packages = append(result.Packages, pkgInfo)
	}

	// Collect call graph information
	if c.cg != nil {
		result.CallGraph = c.collectCallGraphInfo()
	}

	// Calculate statistics
	result.Statistics = c.calculateStatistics(result)

	return result
}

// collectPackageInfo collects information from a single package
func (c *Collector) collectPackageInfo(pkg *packages.Package) *PackageInfo {
	pkgInfo := &PackageInfo{
		PkgPath:    pkg.PkgPath,
		Name:       pkg.Name,
		Files:      pkg.CompiledGoFiles,
		Structs:    make([]TypeInfo, 0),
		Interfaces: make([]TypeInfo, 0),
		Functions:  make([]FunctionInfo, 0),
		Variables:  make([]VariableInfo, 0),
		Constants:  make([]ConstantInfo, 0),
		Imports:    make([]ImportInfo, 0),
	}

	// Iterate through the package scope
	scope := pkg.Types.Scope()
	for _, name := range scope.Names() {
		obj := scope.Lookup(name)

		switch obj := obj.(type) {
		case *types.TypeName:
			// Check if it's a type alias first
			if obj.IsAlias() {
				position := ""
				if obj.Pos().IsValid() {
					position = c.fset.Position(obj.Pos()).String()
				}
				pkgInfo.TypeAliases = append(pkgInfo.TypeAliases, TypeAliasInfo{
					Name:       obj.Name(),
					PkgPath:    obj.Pkg().Path(),
					Position:   position,
					Exported:   obj.Exported(),
					TargetType: types.Unalias(obj.Type()).String(),
				})
				continue
			}
			named, underlying := resolveNamedType(obj.Type())
			switch underlying.(type) {
			case *types.Struct:
				typeInfo := c.collectTypeInfo(obj, named)
				pkgInfo.Structs = append(pkgInfo.Structs, typeInfo)
			case *types.Interface:
				typeInfo := c.collectTypeInfo(obj, named)
				pkgInfo.Interfaces = append(pkgInfo.Interfaces, typeInfo)
			default:
				// Named types that are not struct/interface (e.g. type Duration int64)
				position := ""
				if obj.Pos().IsValid() {
					position = c.fset.Position(obj.Pos()).String()
				}
				info := NamedTypeInfo{
					Name:           obj.Name(),
					PkgPath:        obj.Pkg().Path(),
					Position:       position,
					Exported:       obj.Exported(),
					UnderlyingKind: underlyingKind(underlying),
					UnderlyingType: underlying.String(),
				}
				info.Methods = c.collectTypeMethods(named, obj.Pkg().Path(), obj.Name())
				pkgInfo.NamedTypes = append(pkgInfo.NamedTypes, info)
			}
		case *types.Func:
			funcInfo := c.collectFunctionInfo(obj)
			pkgInfo.Functions = append(pkgInfo.Functions, funcInfo)
		case *types.Var:
			// Only collect package-level variables (not struct fields)
			if obj.IsField() {
				continue
			}
			position := ""
			if obj.Pos().IsValid() {
				position = c.fset.Position(obj.Pos()).String()
			}
			pkgInfo.Variables = append(pkgInfo.Variables, VariableInfo{
				Name:     obj.Name(),
				TypeName: obj.Type().String(),
				Position: position,
				Exported: obj.Exported(),
			})
		case *types.Const:
			position := ""
			if obj.Pos().IsValid() {
				position = c.fset.Position(obj.Pos()).String()
			}
			pkgInfo.Constants = append(pkgInfo.Constants, ConstantInfo{
				Name:     obj.Name(),
				TypeName: obj.Type().String(),
				Value:    obj.Val().ExactString(),
				Position: position,
				Exported: obj.Exported(),
			})
		}
	}

	// Collect imports from the package's direct dependencies
	for path, impPkg := range pkg.Imports {
		alias := ""
		// If the imported package's name differs from the last segment of its path,
		// that means the package has a non-default name; however, we cannot reliably
		// detect per-file rename aliases from the type-checked data alone.
		// We record an alias only when the package name differs from the path's base.
		if impPkg.Name != pathBase(path) {
			alias = impPkg.Name
		}
		pkgInfo.Imports = append(pkgInfo.Imports, ImportInfo{
			Path:  path,
			Alias: alias,
		})
	}

	return pkgInfo
}

// collectTypeInfo collects information about a type
func (c *Collector) collectTypeInfo(obj *types.TypeName, named *types.Named) TypeInfo {
	position := ""
	if obj.Pos().IsValid() {
		position = c.fset.Position(obj.Pos()).String()
	}

	typeInfo := TypeInfo{
		Name:     obj.Name(),
		PkgPath:  obj.Pkg().Path(),
		Position: position,
		Methods:  make([]FunctionInfo, 0),
		Fields:   make([]FieldInfo, 0),
	}

	typeInfo.Methods = c.collectTypeMethods(named, obj.Pkg().Path(), obj.Name())

	// Collect struct fields
	if named != nil {
		if st, ok := named.Underlying().(*types.Struct); ok {
			for i := 0; i < st.NumFields(); i++ {
				field := st.Field(i)
				fieldPos := ""
				if field.Pos().IsValid() {
					fieldPos = c.fset.Position(field.Pos()).String()
				}
				typeInfo.Fields = append(typeInfo.Fields, FieldInfo{
					Name:     field.Name(),
					TypeName: field.Type().String(),
					Position: fieldPos,
					Embedded: field.Embedded(),
					Exported: field.Exported(),
					Tag:      st.Tag(i),
				})
			}
		}
	}

	return typeInfo
}

// collectTypeMethods returns the effective methods of a named type, including
// promoted methods made available through embedded fields. The local receiver
// is always the owner type, so downstream METHOD ids and CFG ids stay aligned.
func (c *Collector) collectTypeMethods(named *types.Named, ownerPkgPath, ownerReceiver string) []FunctionInfo {
	if named == nil || c == nil || c.prog == nil {
		return nil
	}

	seen := make(map[string]bool)
	methods := make([]FunctionInfo, 0, named.NumMethods())
	for _, recvType := range []types.Type{named, types.NewPointer(named)} {
		mset := c.prog.MethodSets.MethodSet(recvType)
		for i := 0; i < mset.Len(); i++ {
			sel := mset.At(i)
			fn, ok := sel.Obj().(*types.Func)
			if !ok || fn == nil {
				continue
			}
			id := methodNodeID(ownerPkgPath, ownerReceiver, fn.Name())
			if seen[id] {
				continue
			}
			seen[id] = true
			methods = append(methods, c.collectSelectedMethodInfo(sel, ownerPkgPath, ownerReceiver))
		}
	}
	return methods
}

func (c *Collector) collectSelectedMethodInfo(sel *types.Selection, ownerPkgPath, ownerReceiver string) FunctionInfo {
	fn, ok := sel.Obj().(*types.Func)
	if !ok || fn == nil {
		return FunctionInfo{}
	}
	info := c.collectFunctionInfo(fn)
	info.Receiver = ownerReceiver
	if !isPromotedSelection(sel) {
		return info
	}

	info.Promoted = true
	info.PromotedFromPosition = info.Position
	info.Position = ""
	info.PromotedFrom = promotedFromQualifiedName(fn)
	info.PromotedFromID = promotedFromMethodID(fn)
	if info.PromotedFrom == "" {
		info.PromotedFrom = methodQualifiedName(ownerPkgPath, ownerReceiver, info.Name)
	}
	if info.PromotedFromID == "" {
		info.PromotedFromID = methodNodeID(ownerPkgPath, ownerReceiver, info.Name)
	}
	return info
}

// collectFunctionInfo collects information about a function
func (c *Collector) collectFunctionInfo(fn *types.Func) FunctionInfo {
	sig := fn.Type().(*types.Signature)
	receiver := ""
	if sig.Recv() != nil {
		receiver = sig.Recv().Type().String()
	}

	position := ""
	if fn.Pos().IsValid() {
		position = c.fset.Position(fn.Pos()).String()
	}

	// Collect parameters
	params := make([]ParamInfo, 0, sig.Params().Len())
	for i := 0; i < sig.Params().Len(); i++ {
		p := sig.Params().At(i)
		params = append(params, ParamInfo{
			Name:     p.Name(),
			TypeName: p.Type().String(),
			Index:    i,
		})
	}

	// Collect results
	results := make([]ParamInfo, 0, sig.Results().Len())
	for i := 0; i < sig.Results().Len(); i++ {
		r := sig.Results().At(i)
		results = append(results, ParamInfo{
			Name:     r.Name(),
			TypeName: r.Type().String(),
			Index:    i,
		})
	}

	return FunctionInfo{
		Name:      fn.Name(),
		Signature: sig.String(),
		Position:  position,
		Receiver:  receiver,
		Params:    params,
		Results:   results,
		Variadic:  sig.Variadic(),
	}
}

// collectCallGraphInfo collects call graph information
func (c *Collector) collectCallGraphInfo() *CallGraphInfo {
	cgInfo := &CallGraphInfo{
		Nodes: make([]CallGraphNode, 0),
		Edges: make([]CallGraphEdge, 0),
	}

	// Map call graph nodes to IDs
	nodeIDs := make(map[*callgraph.Node]int)
	nodeID := 0

	// Collect nodes
	for fn := range c.cg.Nodes {
		if fn == nil {
			continue
		}

		// 泛型实例化函数（如 MapVals[int] / (*Box[int]).Get[int]）的 fn.Name() 带
		// 实例化后缀，且自由泛型函数实例的 fn.Pkg 为 nil——直接取这些字段会让
		// funcKey 匹配不到已声明符号，callee 落成无 file 桩，可渲染的跨包调用边因此
		// 丢失。解析回泛型 Origin，让 Package/Name/Receiver 反映声明形态。
		// 注意：node 标识仍用原始 fn（保持 callgraph.Node 身份与边映射不变）。
		sym := fn
		if orig := fn.Origin(); orig != nil {
			sym = orig
		}

		pkg := ""
		if sym.Pkg != nil && sym.Pkg.Pkg != nil {
			pkg = sym.Pkg.Pkg.Path()
		}

		if c.shouldFilterPkg(pkg) {
			continue
		}

		node := c.cg.Nodes[fn]
		nodeIDs[node] = nodeID

		name := sym.Name()

		receiver := ""
		if sym.Signature != nil && sym.Signature.Recv() != nil {
			receiver = sym.Signature.Recv().Type().String()
		}

		cgInfo.Nodes = append(cgInfo.Nodes, CallGraphNode{
			ID:       nodeID,
			Function: fn.String(),
			Package:  pkg,
			Name:     name,
			Receiver: receiver,
		})
		nodeID++
	}

	// Collect edges — only between nodes that passed filtering.
	for fn := range c.cg.Nodes {
		node := c.cg.Nodes[fn]
		fromID, fromOK := nodeIDs[node]
		if !fromOK {
			continue
		}

		for _, edge := range node.Out {
			toID, toOK := nodeIDs[edge.Callee]
			if !toOK {
				continue
			}

			position := ""
			if edge.Pos().IsValid() {
				position = c.fset.Position(edge.Pos()).String()
			}

			cgInfo.Edges = append(cgInfo.Edges, CallGraphEdge{
				From:     fromID,
				To:       toID,
				Position: position,
			})
		}
	}

	return cgInfo
}

// calculateStatistics calculates analysis statistics
func (c *Collector) calculateStatistics(result *AnalysisResult) Statistics {
	stats := Statistics{
		NumPackages: len(result.Packages),
	}

	for _, pkg := range result.Packages {
		stats.NumStructs += len(pkg.Structs)
		stats.NumInterfaces += len(pkg.Interfaces)
		stats.NumFunctions += len(pkg.Functions)
	}

	if result.CallGraph != nil {
		stats.NumCallEdges = len(result.CallGraph.Edges)
	}

	return stats
}

// pathBase returns the last element of a slash-separated path (like path.Base
// but without importing "path").
func pathBase(p string) string {
	if i := strings.LastIndex(p, "/"); i >= 0 {
		return p[i+1:]
	}
	return p
}

// underlyingKind returns a short string describing the kind of an underlying type.
func underlyingKind(t types.Type) string {
	switch t.(type) {
	case *types.Basic:
		return "basic"
	case *types.Slice:
		return "slice"
	case *types.Array:
		return "array"
	case *types.Map:
		return "map"
	case *types.Chan:
		return "chan"
	case *types.Signature:
		return "func"
	case *types.Pointer:
		return "pointer"
	case *types.Struct:
		return "struct"
	case *types.Interface:
		return "interface"
	default:
		return "other"
	}
}

func resolveNamedType(t types.Type) (*types.Named, types.Type) {
	switch tt := t.(type) {
	case *types.Named:
		underlying := tt.Underlying()
		return tt, underlying
	case *types.Alias:
		unaliased := types.Unalias(tt)
		if named, ok := unaliased.(*types.Named); ok {
			underlying := named.Underlying()
			return named, underlying
		}
		return nil, unaliased.Underlying()
	default:
		return nil, t.Underlying()
	}
}
