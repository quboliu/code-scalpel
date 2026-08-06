package golang

import (
	"go/ast"
	"go/token"
	"strings"

	"golang.org/x/tools/go/packages"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// ASTInfo holds AST-derived information (end positions, doc comments)
// indexed by entity identifier for fast lookup during IR conversion.
type ASTInfo struct {
	// EndPositions maps "pkgPath.Name" → end position string
	EndPositions map[string]string
	// Docs maps "pkgPath.Name" → doc comment text
	Docs map[string]string
}

// ExtractASTInfo walks AST files from loaded packages and collects
// end positions and doc comments for all top-level declarations.
func ExtractASTInfo(pkgs []*packages.Package, fset *token.FileSet) *ASTInfo {
	info := &ASTInfo{
		EndPositions: make(map[string]string),
		Docs:         make(map[string]string),
	}

	for _, pkg := range pkgs {
		for _, file := range pkg.Syntax {
			for _, decl := range file.Decls {
				switch d := decl.(type) {
				case *ast.GenDecl:
					for _, spec := range d.Specs {
						switch s := spec.(type) {
						case *ast.TypeSpec:
							key := pkg.PkgPath + "." + s.Name.Name
							info.EndPositions[key] = fset.Position(s.End()).String()
							doc := docText(s.Doc, d.Doc)
							if doc != "" {
								info.Docs[key] = doc
							}
						case *ast.ValueSpec:
							for _, name := range s.Names {
								if name.Name == "_" {
									continue
								}
								key := pkg.PkgPath + "." + name.Name
								info.EndPositions[key] = fset.Position(s.End()).String()
								doc := docText(s.Doc, d.Doc)
								if doc != "" {
									info.Docs[key] = doc
								}
							}
						}
					}

				case *ast.FuncDecl:
					key := funcDeclKey(pkg.PkgPath, d)
					if d.Body != nil {
						info.EndPositions[key] = fset.Position(d.Body.End()).String()
					} else {
						info.EndPositions[key] = fset.Position(d.End()).String()
					}
					if d.Doc != nil && d.Doc.Text() != "" {
						info.Docs[key] = strings.TrimSpace(d.Doc.Text())
					}
				}
			}
		}
	}

	return info
}

// funcDeclKey returns the lookup key for a function declaration.
// For methods: "pkgPath.RecvType.MethodName"
// For functions: "pkgPath.FuncName"
func funcDeclKey(pkgPath string, d *ast.FuncDecl) string {
	if d.Recv != nil && len(d.Recv.List) > 0 {
		recvType := exprTypeName(d.Recv.List[0].Type)
		return pkgPath + "." + recvType + "." + d.Name.Name
	}
	return pkgPath + "." + d.Name.Name
}

// exprTypeName extracts the type name from a receiver expression,
// stripping pointer indirection.
func exprTypeName(expr ast.Expr) string {
	switch e := expr.(type) {
	case *ast.Ident:
		return e.Name
	case *ast.StarExpr:
		return exprTypeName(e.X)
	case *ast.IndexExpr:
		// Generic type: T[X]
		return exprTypeName(e.X)
	case *ast.IndexListExpr:
		// Generic type: T[X, Y]
		return exprTypeName(e.X)
	default:
		return ""
	}
}

// docText returns the first non-empty doc comment from the candidates.
func docText(candidates ...*ast.CommentGroup) string {
	for _, cg := range candidates {
		if cg != nil {
			text := strings.TrimSpace(cg.Text())
			if text != "" {
				return text
			}
		}
	}
	return ""
}

// GetEndLine extracts end line number from a position string.
func (a *ASTInfo) GetEndLine(key string) int32 {
	pos, ok := a.EndPositions[key]
	if !ok || pos == "" {
		return 0
	}
	// Parse "file:line:col" from right
	remaining := pos
	for range 2 {
		i := strings.LastIndex(remaining, ":")
		if i <= 0 {
			break
		}
		remaining = remaining[:i]
	}
	// Now parse the line number: it's between the last colon of remaining and the rest
	// Actually let's just re-parse properly
	loc := parseLocation(pos)
	if loc != nil {
		return loc.StartLine // StartLine of the end position = end line
	}
	return 0
}

// GetDoc returns the doc comment for a key.
func (a *ASTInfo) GetDoc(key string) string {
	return a.Docs[key]
}

// enrichIRWithAST enriches IR nodes with end_line and doc from AST info,
// and generates FIELD_OF_TYPE edges for struct fields referencing named types.
func enrichIRWithAST(ir *irv1.AnalysisResult, astInfo *ASTInfo) {
	if astInfo == nil {
		return
	}

	// Build node ID set for FIELD_OF_TYPE resolution.
	nodeIDs := make(map[string]bool, len(ir.Nodes))
	for _, n := range ir.Nodes {
		nodeIDs[n.Id] = true
	}

	var fieldOfTypeCount int64

	for _, node := range ir.Nodes {
		qn := node.GetQualifiedName()
		if qn == "" {
			continue
		}

		// Enrich end_line
		if endLine := astInfo.GetEndLine(qn); endLine > 0 {
			if node.Location == nil {
				node.Location = &irv1.Location{}
			}
			if node.Location.EndLine == 0 {
				node.Location.EndLine = endLine
			}
		}

		// Enrich doc
		if doc := astInfo.GetDoc(qn); doc != "" {
			if node.Properties == nil {
				node.Properties = make(map[string]string)
			}
			if _, exists := node.Properties["doc"]; !exists {
				node.Properties["doc"] = doc
			}
		}

		// For methods: try "pkgPath.RecvType.MethodName" key
		if node.Type == irv1.NodeType_NODE_TYPE_METHOD {
			// qualified_name is like "(RecvType).MethodName", but the AST key
			// is "pkgPath.RecvType.MethodName". Reconstruct from node ID.
			// node.Id is "method:pkgPath.RecvType.MethodName"
			if trimmed, ok := strings.CutPrefix(node.Id, "method:"); ok {
				if endLine := astInfo.GetEndLine(trimmed); endLine > 0 {
					if node.Location == nil {
						node.Location = &irv1.Location{}
					}
					if node.Location.EndLine == 0 {
						node.Location.EndLine = endLine
					}
				}
				if doc := astInfo.GetDoc(trimmed); doc != "" {
					if node.Properties == nil {
						node.Properties = make(map[string]string)
					}
					if _, exists := node.Properties["doc"]; !exists {
						node.Properties["doc"] = doc
					}
				}
			}
		}

		// Generate FIELD_OF_TYPE edge for Field nodes
		if node.Type == irv1.NodeType_NODE_TYPE_FIELD {
			typeName := ""
			if node.Properties != nil {
				typeName = node.Properties["type"]
			}
			if typeName == "" {
				continue
			}
			// Extract package path from field ID: "field:pkg.Struct.Field"
			fieldID := node.Id
			defaultPkg := ""
			if trimmed, ok := strings.CutPrefix(fieldID, "field:"); ok {
				// "pkg.path.Struct.Field" → find package portion
				// The package is everything before the second-to-last dot
				parts := strings.Split(trimmed, ".")
				if len(parts) >= 3 {
					defaultPkg = strings.Join(parts[:len(parts)-2], ".")
				}
			}

			coreType := stripTypeWrappers(typeName)
			if coreType == "" || isBuiltinType(coreType) {
				continue
			}

			pkg, name := resolveQualifiedTypeName(coreType, defaultPkg)
			if name == "" {
				continue
			}

			for _, prefix := range []string{"struct", "interface", "type", "alias"} {
				candidateID := prefix + ":" + pkg + "." + name
				if nodeIDs[candidateID] {
					ir.Edges = append(ir.Edges, &irv1.Edge{
						SourceId: fieldID,
						TargetId: candidateID,
						Type:     irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
					})
					fieldOfTypeCount++
					break
				}
			}
		}
	}

	if ir.Metrics != nil && fieldOfTypeCount > 0 {
		ir.Metrics.TotalEdges += fieldOfTypeCount
		if ir.Metrics.EdgesByType == nil {
			ir.Metrics.EdgesByType = make(map[string]int64)
		}
		ir.Metrics.EdgesByType["FIELD_OF_TYPE"] += fieldOfTypeCount
	}
}
