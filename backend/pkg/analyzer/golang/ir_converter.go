package golang

import (
	"fmt"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// ToIR converts a Go analysis result to the standard IR format.
func ToIR(result *AnalysisResult, version string) (*irv1.AnalysisResult, error) {
	if result == nil {
		return nil, fmt.Errorf("nil analysis result")
	}

	ir := &irv1.AnalysisResult{
		Language:        "go",
		AnalyzerVersion: version,
		AnalyzedAt:      timestamppb.New(time.Now()),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           make([]*irv1.Edge, 0),
		Metrics:         &irv1.AnalysisMetrics{},
	}

	nodeByType := make(map[string]int64)
	edgeByType := make(map[string]int64)
	nodeIDMap := make(map[string]bool)
	pkgNodeByPath := make(map[string]string)
	funcNodeByKey := make(map[string]string)

	addNode := func(node *irv1.Node, typeKey string) {
		if nodeIDMap[node.Id] {
			return
		}
		ir.Nodes = append(ir.Nodes, node)
		nodeByType[typeKey]++
		nodeIDMap[node.Id] = true
	}

	addEdge := func(edge *irv1.Edge, typeKey string) {
		ir.Edges = append(ir.Edges, edge)
		edgeByType[typeKey]++
	}

	// Convert packages
	for _, pkg := range result.Packages {
		pkgNodeID := fmt.Sprintf("pkg:%s", pkg.PkgPath)
		addNode(&irv1.Node{
			Id:            pkgNodeID,
			Type:          irv1.NodeType_NODE_TYPE_PACKAGE,
			Name:          pkg.Name,
			QualifiedName: pkg.PkgPath,
			Properties:    map[string]string{"file_count": fmt.Sprintf("%d", len(pkg.Files))},
		}, "PACKAGE")
		pkgNodeByPath[pkg.PkgPath] = pkgNodeID

		// Convert files
		for _, filePath := range pkg.Files {
			baseName := filepath.Base(filePath)
			fileNodeID := fmt.Sprintf("file:%s/%s", pkg.PkgPath, baseName)
			addNode(&irv1.Node{
				Id:            fileNodeID,
				Type:          irv1.NodeType_NODE_TYPE_FILE,
				Name:          baseName,
				QualifiedName: fmt.Sprintf("%s/%s", pkg.PkgPath, baseName),
				Location:      &irv1.Location{FilePath: filePath},
			}, "FILE")
			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: fileNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}

		// Convert structs
		for _, s := range pkg.Structs {
			structNodeID := fmt.Sprintf("struct:%s.%s", pkg.PkgPath, s.Name)
			structProps := map[string]string{"method_count": fmt.Sprintf("%d", len(s.Methods))}
			if promotedCount := countPromotedMethods(s.Methods); promotedCount > 0 {
				structProps["promoted_method_count"] = fmt.Sprintf("%d", promotedCount)
			}
			addNode(&irv1.Node{
				Id:            structNodeID,
				Type:          irv1.NodeType_NODE_TYPE_STRUCT,
				Name:          s.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, s.Name),
				Location:      parseLocation(s.Position),
				Properties:    structProps,
			}, "STRUCT")

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: structNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")

			for i := range s.Methods {
				m := s.Methods[i]
				methodID := methodNodeID(pkg.PkgPath, s.Name, m.Name)
				addNode(&irv1.Node{
					Id:            methodID,
					Type:          irv1.NodeType_NODE_TYPE_METHOD,
					Name:          m.Name,
					QualifiedName: methodQualifiedName(pkg.PkgPath, s.Name, m.Name),
					Location:      parseLocation(m.Position),
					Properties:    methodNodeProperties(s.Name, m),
				}, "METHOD")
				funcNodeByKey[funcKey(pkg.PkgPath, s.Name, m.Name)] = methodID

				addEdge(&irv1.Edge{
					SourceId: structNodeID,
					TargetId: methodID,
					Type:     irv1.EdgeType_EDGE_TYPE_DEFINES,
				}, "DEFINES")
			}

			// Convert struct fields
			for _, f := range s.Fields {
				fieldNodeID := fmt.Sprintf("field:%s.%s.%s", pkg.PkgPath, s.Name, f.Name)
				props := map[string]string{
					"type":     f.TypeName,
					"exported": fmt.Sprintf("%t", f.Exported),
				}
				if f.Tag != "" {
					props["tag"] = f.Tag
				}
				if f.Embedded {
					props["embedded"] = "true"
				}
				addNode(&irv1.Node{
					Id:            fieldNodeID,
					Type:          irv1.NodeType_NODE_TYPE_FIELD,
					Name:          f.Name,
					QualifiedName: fmt.Sprintf("%s.%s.%s", pkg.PkgPath, s.Name, f.Name),
					Location:      parseLocation(f.Position),
					Properties:    props,
				}, "FIELD")

				// struct → field 走 DEFINES（成员所属），不是 CONTAINS（容器组织）。
				// CONTAINS 不允许 STRUCT 作 source 也不允许 FIELD 作 target（见 ADR-0004 §CONTAINS）；
				// DEFINES 显式允许 STRUCT/CLASS 等定义 FIELD/METHOD/PARAMETER/RESULT。
				// prometheus discovery/targetgroup.Group 实测触发。
				addEdge(&irv1.Edge{
					SourceId: structNodeID,
					TargetId: fieldNodeID,
					Type:     irv1.EdgeType_EDGE_TYPE_DEFINES,
				}, "DEFINES")

				// Embedded fields generate an EMBEDS edge from struct to the embedded type
				if f.Embedded {
					embeddedPkg, embeddedName := resolveQualifiedTypeName(f.TypeName, pkg.PkgPath)
					if embeddedName != "" {
						// Try to find the embedded type node (struct or interface)
						for _, candidate := range []string{
							fmt.Sprintf("struct:%s.%s", embeddedPkg, embeddedName),
							fmt.Sprintf("interface:%s.%s", embeddedPkg, embeddedName),
						} {
							if nodeIDMap[candidate] {
								addEdge(&irv1.Edge{
									SourceId: structNodeID,
									TargetId: candidate,
									Type:     irv1.EdgeType_EDGE_TYPE_EMBEDS,
								}, "EMBEDS")
								break
							}
						}
					}
				}
			}
		}

		// Convert interfaces
		for _, iface := range pkg.Interfaces {
			ifaceNodeID := fmt.Sprintf("interface:%s.%s", pkg.PkgPath, iface.Name)
			addNode(&irv1.Node{
				Id:            ifaceNodeID,
				Type:          irv1.NodeType_NODE_TYPE_INTERFACE,
				Name:          iface.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, iface.Name),
				Location:      parseLocation(iface.Position),
			}, "INTERFACE")

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: ifaceNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}

		// Convert functions
		for i := range pkg.Functions {
			f := pkg.Functions[i]
			funcNodeID := functionNodeID(pkg.PkgPath, f.Name)
			addNode(&irv1.Node{
				Id:            funcNodeID,
				Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
				Name:          f.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, f.Name),
				Location:      parseLocation(f.Position),
				Properties:    map[string]string{"signature": f.Signature},
			}, "FUNCTION")
			funcNodeByKey[funcKey(pkg.PkgPath, "", f.Name)] = funcNodeID

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: funcNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}

		// Convert variables
		for _, v := range pkg.Variables {
			varNodeID := variableNodeID(pkg.PkgPath, v.Name)
			addNode(&irv1.Node{
				Id:            varNodeID,
				Type:          irv1.NodeType_NODE_TYPE_VARIABLE,
				Name:          v.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, v.Name),
				Location:      parseLocation(v.Position),
				Properties: map[string]string{
					"type":     v.TypeName,
					"exported": fmt.Sprintf("%t", v.Exported),
				},
			}, "VARIABLE")
			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: varNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}

		// Convert constants
		for _, c := range pkg.Constants {
			constNodeID := fmt.Sprintf("const:%s.%s", pkg.PkgPath, c.Name)
			addNode(&irv1.Node{
				Id:            constNodeID,
				Type:          irv1.NodeType_NODE_TYPE_CONSTANT,
				Name:          c.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, c.Name),
				Location:      parseLocation(c.Position),
				Properties: map[string]string{
					"type":     c.TypeName,
					"value":    c.Value,
					"exported": fmt.Sprintf("%t", c.Exported),
				},
			}, "CONSTANT")
			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: constNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}

		// Convert named types (non-struct, non-interface)
		for _, nt := range pkg.NamedTypes {
			ntNodeID := fmt.Sprintf("type:%s.%s", pkg.PkgPath, nt.Name)
			typeProps := map[string]string{
				"exported":        fmt.Sprintf("%t", nt.Exported),
				"underlying_kind": nt.UnderlyingKind,
				"underlying_type": nt.UnderlyingType,
				"method_count":    fmt.Sprintf("%d", len(nt.Methods)),
			}
			if promotedCount := countPromotedMethods(nt.Methods); promotedCount > 0 {
				typeProps["promoted_method_count"] = fmt.Sprintf("%d", promotedCount)
			}
			addNode(&irv1.Node{
				Id:            ntNodeID,
				Type:          irv1.NodeType_NODE_TYPE_NAMED_TYPE,
				Name:          nt.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, nt.Name),
				Location:      parseLocation(nt.Position),
				Properties:    typeProps,
			}, "NAMED_TYPE")

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: ntNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")

			// DEFINES edges for methods
			for i := range nt.Methods {
				m := nt.Methods[i]
				methodID := methodNodeID(pkg.PkgPath, nt.Name, m.Name)
				addNode(&irv1.Node{
					Id:            methodID,
					Type:          irv1.NodeType_NODE_TYPE_METHOD,
					Name:          m.Name,
					QualifiedName: methodQualifiedName(pkg.PkgPath, nt.Name, m.Name),
					Location:      parseLocation(m.Position),
					Properties:    methodNodeProperties(nt.Name, m),
				}, "METHOD")
				funcNodeByKey[funcKey(pkg.PkgPath, nt.Name, m.Name)] = methodID

				addEdge(&irv1.Edge{
					SourceId: ntNodeID,
					TargetId: methodID,
					Type:     irv1.EdgeType_EDGE_TYPE_DEFINES,
				}, "DEFINES")
			}
		}

		// Convert type aliases
		for _, ta := range pkg.TypeAliases {
			aliasNodeID := fmt.Sprintf("alias:%s.%s", pkg.PkgPath, ta.Name)
			addNode(&irv1.Node{
				Id:            aliasNodeID,
				Type:          irv1.NodeType_NODE_TYPE_TYPE_ALIAS,
				Name:          ta.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, ta.Name),
				Location:      parseLocation(ta.Position),
				Properties: map[string]string{
					"exported":    fmt.Sprintf("%t", ta.Exported),
					"target_type": ta.TargetType,
				},
			}, "TYPE_ALIAS")

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: aliasNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")

			// ALIASES edge to the target type if it's a known node
			targetPkg, targetName := resolveQualifiedTypeName(ta.TargetType, pkg.PkgPath)
			if targetName != "" {
				for _, prefix := range []string{"struct", "interface", "type", "alias"} {
					candidate := fmt.Sprintf("%s:%s.%s", prefix, targetPkg, targetName)
					if nodeIDMap[candidate] {
						addEdge(&irv1.Edge{
							SourceId: aliasNodeID,
							TargetId: candidate,
							Type:     irv1.EdgeType_EDGE_TYPE_ALIASES,
						}, "ALIASES")
						break
					}
				}
			}
		}

		// Convert imports
		for _, imp := range pkg.Imports {
			targetPkgNodeID := fmt.Sprintf("pkg:%s", imp.Path)
			// Create target package node if not already present
			if !nodeIDMap[targetPkgNodeID] {
				targetName := pathBase(imp.Path)
				if imp.Alias != "" {
					targetName = imp.Alias
				}
				addNode(&irv1.Node{
					Id:            targetPkgNodeID,
					Type:          irv1.NodeType_NODE_TYPE_PACKAGE,
					Name:          targetName,
					QualifiedName: imp.Path,
				}, "PACKAGE")
			}
			props := map[string]string{}
			if imp.Alias != "" {
				props["alias"] = imp.Alias
			}
			addEdge(&irv1.Edge{
				SourceId:   pkgNodeID,
				TargetId:   targetPkgNodeID,
				Type:       irv1.EdgeType_EDGE_TYPE_IMPORTS,
				Properties: props,
			}, "IMPORTS")
		}
	}

	// Convert call graph edges
	if result.CallGraph != nil {
		cgNodeToTarget := make(map[int]string)
		for _, node := range result.CallGraph.Nodes {
			if node.Name == "" {
				continue
			}

			pkgPath := node.Package
			recv := baseTypeName(node.Receiver)
			key := funcKey(pkgPath, recv, node.Name)

			targetID, ok := funcNodeByKey[key]
			if !ok {
				if recv != "" {
					targetID = methodNodeID(pkgPath, recv, node.Name)
					addNode(&irv1.Node{
						Id:            targetID,
						Type:          irv1.NodeType_NODE_TYPE_METHOD,
						Name:          node.Name,
						QualifiedName: methodQualifiedName(pkgPath, recv, node.Name),
						Properties:    map[string]string{"receiver": recv},
					}, "METHOD")
				} else {
					targetID = functionNodeID(pkgPath, node.Name)
					addNode(&irv1.Node{
						Id:            targetID,
						Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
						Name:          node.Name,
						QualifiedName: fmt.Sprintf("%s.%s", pkgPath, node.Name),
					}, "FUNCTION")
				}

				if pkgNodeID, ok := pkgNodeByPath[pkgPath]; ok {
					addEdge(&irv1.Edge{
						SourceId: pkgNodeID,
						TargetId: targetID,
						Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
					}, "CONTAINS")
				}

				funcNodeByKey[key] = targetID
			}

			cgNodeToTarget[node.ID] = targetID
		}

		for _, edge := range result.CallGraph.Edges {
			sourceID := cgNodeToTarget[edge.From]
			targetID := cgNodeToTarget[edge.To]
			if sourceID == "" || targetID == "" {
				continue
			}
			addEdge(&irv1.Edge{
				SourceId:   sourceID,
				TargetId:   targetID,
				Type:       irv1.EdgeType_EDGE_TYPE_CALLS,
				Properties: map[string]string{"position": edge.Position},
			}, "CALLS")
		}
	}

	ir.Metrics = &irv1.AnalysisMetrics{
		TotalNodes:  int64(len(ir.Nodes)),
		TotalEdges:  int64(len(ir.Edges)),
		TotalFiles:  int64(result.Statistics.NumPackages),
		NodesByType: nodeByType,
		EdgesByType: edgeByType,
	}

	return ir, nil
}

// parseLocation parses a Go position string (e.g., "file.go:10:5") into Location.
// The format produced by token.Position.String() is "filepath:line:column".
func parseLocation(pos string) *irv1.Location {
	if pos == "" {
		return nil
	}

	loc := &irv1.Location{}

	// Parse from right to left to handle colons in file paths (e.g. Windows paths).
	// token.Position.String() produces "file:line:column" or "file:line".

	// Try to extract the last numeric segment.
	var nums []int32
	remaining := pos
	for range 2 {
		i := strings.LastIndex(remaining, ":")
		if i <= 0 {
			break
		}
		n, err := strconv.Atoi(remaining[i+1:])
		if err != nil {
			break
		}
		nums = append(nums, int32(n))
		remaining = remaining[:i]
	}

	loc.FilePath = remaining
	switch len(nums) {
	case 2: // file:line:column — nums are [column, line] (parsed right-to-left)
		loc.StartLine = nums[1]
		loc.StartColumn = nums[0]
	case 1: // file:line
		loc.StartLine = nums[0]
	}

	return loc
}

func funcKey(pkgPath, receiver, name string) string {
	return fmt.Sprintf("%s|%s|%s", pkgPath, receiver, name)
}

func methodNodeProperties(receiver string, method FunctionInfo) map[string]string {
	props := map[string]string{
		"signature": method.Signature,
		"receiver":  receiver,
	}
	if method.Promoted {
		props["promoted"] = "true"
		if method.PromotedFrom != "" {
			props["promoted_from"] = method.PromotedFrom
		}
		if method.PromotedFromID != "" {
			props["promoted_from_id"] = method.PromotedFromID
		}
		if method.PromotedFromPosition != "" {
			props["promoted_from_position"] = method.PromotedFromPosition
		}
	}
	return props
}

func countPromotedMethods(methods []FunctionInfo) int {
	count := 0
	for i := range methods {
		method := methods[i]
		if method.Promoted {
			count++
		}
	}
	return count
}

// relativizeNodeFilePaths 把所有节点的 Location.FilePath 相对化到源根（A7，task 202606220657）：
// Go analyzer 经 go/packages 拿到的是绝对路径（沙箱 `/tmp/job-<uuid>/source/<rel>`），泄漏进
// `file` 属性后下游（files.Service 归档相对 key、profile file:line 深链）都对不上。相对化到
// 源根 → `<rel>`（归档相对）。源根外的文件（dep module cache，rel 以 .. 开头）保持原样。
func relativizeNodeFilePaths(ir *irv1.AnalysisResult, root string) {
	if ir == nil || strings.TrimSpace(root) == "" {
		return
	}
	root = filepath.Clean(root)
	for _, n := range ir.GetNodes() {
		loc := n.GetLocation()
		if loc == nil || loc.GetFilePath() == "" {
			continue
		}
		fp := loc.GetFilePath()
		if !filepath.IsAbs(fp) {
			continue // 已是相对路径，不动
		}
		rel, err := filepath.Rel(root, fp)
		if err != nil || strings.HasPrefix(rel, "..") {
			continue // 源根之外（依赖 module cache 等）保持原样
		}
		loc.FilePath = filepath.ToSlash(rel)
	}
}

// relativizeEdgePositions 把所有边 Properties["position"] 里的沙箱绝对路径相对化到源根
// （A7 扩展，task 202606221050）：Go CALLS 边的 position 来自 token.Position
// （`/tmp/job-<uuid>/source/<rel>:line:col`），与节点 file 同源泄漏。节点 file 已由
// relativizeNodeFilePaths 根治，但 edge position 此前漏网；下游（profile 关键流程图的
// file:line 调用点注解）会暴露沙箱路径，故同样相对化。规则与节点一致：仅相对化源根内的
// 绝对路径，源根外（dep cache）与已相对的不动；行列后缀原样保留。
func relativizeEdgePositions(ir *irv1.AnalysisResult, root string) {
	if ir == nil || strings.TrimSpace(root) == "" {
		return
	}
	root = filepath.Clean(root)
	for _, e := range ir.GetEdges() {
		props := e.GetProperties()
		if props == nil {
			continue
		}
		if pos, ok := props["position"]; ok && pos != "" {
			props["position"] = relativizePosition(pos, root)
		}
	}
}

// relativizePosition 相对化 token.Position.String() 形态的 position 串
// （`file:line:col` / `file:line` / `file`）里的文件路径，行列后缀原样保留。
// 从右侧剥离至多两段纯数字后缀作为 col/line（Linux 文件路径不含 `:`），其余为 file 段，
// 按 relativizeNodeFilePaths 同规则相对化后回拼。无法判别（已相对/源根外/拆不出）时原样返回。
func relativizePosition(pos, root string) string {
	if pos == "" {
		return pos
	}
	file := pos
	suffix := ""
	for i := 0; i < 2; i++ {
		idx := strings.LastIndexByte(file, ':')
		if idx < 0 {
			break
		}
		seg := file[idx+1:]
		if !isAllDigits(seg) {
			break
		}
		suffix = file[idx:] + suffix
		file = file[:idx]
	}
	if file == "" || !filepath.IsAbs(file) {
		return pos // 已相对或拆不出绝对 file，原样
	}
	rel, err := filepath.Rel(root, file)
	if err != nil || strings.HasPrefix(rel, "..") {
		return pos // 源根之外保持原样
	}
	return filepath.ToSlash(rel) + suffix
}

func isAllDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

// methodQualifiedName 构造方法的 qualified_name，**带包限定**：`pkg/path.(Receiver).Method`。
// 与函数（pkg/path.Func）、结构体（pkg/path.Struct）的 qn 一致，让下游按包归并的查询
// （pkg/graph/neo4j entityPackageExpr 的 `.(` 分支）能正确切出包，而非把受体名当成包
// （task 202606220410：根治 Go 方法 qn 缺包导致的 (Receiver) 伪包）。pkgPath 为空时退回
// 旧形态 (Receiver).Method（包不可解析，下游自然归为 unknown/剔除）。
func methodQualifiedName(pkgPath, receiver, name string) string {
	if strings.TrimSpace(pkgPath) == "" {
		return fmt.Sprintf("(%s).%s", receiver, name)
	}
	return fmt.Sprintf("%s.(%s).%s", pkgPath, receiver, name)
}

func baseTypeName(typeStr string) string {
	if typeStr == "" {
		return ""
	}
	typeStr = strings.TrimPrefix(typeStr, "*")
	// 去掉泛型类型实参/形参后缀："Box[int]" / "Box[T]" / "Box[pkg.X]" → "Box"。
	// 类型名总在第一个 '[' 之前；实参里可能含 '.'，故必须先截断再取末段，否则
	// LastIndex(".") 会落到实参内部（如 "Box[a.b.C]"）取出错误的名字。
	if i := strings.IndexByte(typeStr, '['); i != -1 {
		typeStr = typeStr[:i]
	}
	if idx := strings.LastIndex(typeStr, "."); idx != -1 {
		return typeStr[idx+1:]
	}
	return typeStr
}

// resolveQualifiedTypeName extracts (pkgPath, typeName) from a fully qualified
// type string like "*github.com/foo/bar.Baz" or "io.Reader".
// If the type has no package qualifier (e.g. "MyType"), defaultPkg is used.
func resolveQualifiedTypeName(typeStr, defaultPkg string) (string, string) {
	if typeStr == "" {
		return "", ""
	}
	typeStr = strings.TrimPrefix(typeStr, "*")

	// Find the last dot — separates package path from type name
	dotIdx := strings.LastIndex(typeStr, ".")
	if dotIdx == -1 {
		// No package qualifier — assume same package
		return defaultPkg, typeStr
	}

	return typeStr[:dotIdx], typeStr[dotIdx+1:]
}
