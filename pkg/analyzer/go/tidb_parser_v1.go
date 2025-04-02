package goscalpel

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_go "github.com/tree-sitter/tree-sitter-go/bindings/go"
)

// StructField 表示结构体字段
type StructField struct {
	Name     string `json:"name"`
	TypeName string `json:"type_name"`
	Comment  string `json:"comment"`
}

// StructInfo 表示结构体信息
// type StructInfo struct {
// 	Name    string         `json:"name"`
// 	Fields  []StructField  `json:"fields"`
// 	Methods []FunctionInfo `json:"methods"`
// 	Comment string         `json:"comment"`
// }

// FunctionParam 表示函数参数
type FunctionParam struct {
	Name     string `json:"name"`
	TypeName string `json:"type_name"`
}

// FunctionInfo 表示函数信息
type FunctionInfo struct {
	Name         string          `json:"name"`
	ReceiverType string          `json:"receiver_type,omitempty"`
	Params       []FunctionParam `json:"params"`
	ReturnTypes  []string        `json:"return_types"`
	Signature    string          `json:"signature"`
	Comment      string          `json:"comment"`
}

// Declaration
type FieldDeclarationInfo struct {
	Text              string `json:"text"`
	FieldIdentifier   string `json:"field_identifier"`
	PackageIdentifier string `json:"package_identifier"`
	TypeIdentifier    string `json:"type_identifier"`
}

// 一个type 主要有三种基本结构组成, 标识符, Field字段名, 方法名
type TypeDeclarationInfo struct {
	TypeIdentifier           string                 `json:"type_identifier"`
	FieldDeclarationInfoList []FieldDeclarationInfo `json:"field_info_list"`
	MethodInfoList           []FunctionInfo         `json:"method_info_list"`
}

// NodeTypeStats 表示节点类型统计信息
type NodeTypeStats struct {
	Count      int     `json:"count"`
	Percentage float64 `json:"percentage"`
}

// NodeStatistics 表示节点统计信息
type NodeStatistics struct {
	TotalNodes int                      `json:"total_nodes"`
	TypeStats  map[string]NodeTypeStats `json:"type_stats"`
}

// GoCodeScalpel 是 Go 代码分析器
type GoCodeScalpel struct {
	FilePath      string              `json:"file_path"`
	SourceCode    string              `json:"source_code"`
	Parser        *tree_sitter.Parser `json:"parser"`
	Tree          *tree_sitter.Tree   `json:"tree"`
	RootNode      *tree_sitter.Node   `json:"root_node"`
	NodeTypeStats map[string]int      `json:"node_type_stats"`
	// Structs         map[string]*StructInfo    `json:"structs"`
	// Methods         map[string][]FunctionInfo `json:"methods"`
	// StandaloneFuncs []FunctionInfo            `json:"standalone_funcs"`
}

// NewGoCodeScalpel 创建一个新的 Go 代码分析器
func NewGoCodeScalpel(filePath string) (*GoCodeScalpel, error) {
	analyzer := &GoCodeScalpel{
		FilePath:      filePath,
		NodeTypeStats: make(map[string]int),
		// Structs:       make(map[string]*StructInfo),
		// Methods:       make(map[string][]FunctionInfo),
	}

	// 设置解析器
	analyzer.Parser = tree_sitter.NewParser()
	analyzer.Parser.SetLanguage(tree_sitter.NewLanguage(tree_sitter_go.Language()))

	// 读取文件
	sourceCode, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("读取文件失败: %v", err)
	}
	analyzer.SourceCode = string(sourceCode)

	// 解析代码 - 使用 ParseCtx 替代已弃用的 Parse 方法
	readCallback := func(offset int, position tree_sitter.Point) []byte {
		return sourceCode[offset:]
	}

	analyzer.Tree = analyzer.Parser.ParseWithOptions(readCallback, nil, nil)
	analyzer.RootNode = analyzer.Tree.RootNode()

	// 统计节点类型
	analyzer.countNodeTypes()

	return analyzer, nil
}

// countNodeTypes 统计AST中所有类型的节点数量
func (a *GoCodeScalpel) countNodeTypes() {
	// 函数是一等公民 Note: 这里不是不需要返回值类型作为函数类型的一部分，而是这个函数正好没有。
	// 如果有返回值，是这种形式: var traverse func(*tree_sitter.Node) int
	var traverse func(*tree_sitter.Node)
	traverse = func(node *tree_sitter.Node) { // Note: Go语言中的闭包用法。这个也要学会并掌握。
		nodeType := node.Kind()
		a.NodeTypeStats[nodeType]++

		for i := 0; i < int(node.ChildCount()); i++ {
			child := node.Child(uint(i))
			if child != nil {
				traverse(child)
			}
		}
	}
	traverse(a.RootNode)
}

// GetNodeTypeStatistics 获取节点类型统计的详细信息
func (a *GoCodeScalpel) GetNodeTypeStatistics() NodeStatistics {
	totalNodes := 0
	for _, count := range a.NodeTypeStats {
		totalNodes += count
	}

	stats := make(map[string]NodeTypeStats)

	// 将节点类型按数量排序
	var nodeTypes []string
	for nodeType := range a.NodeTypeStats {
		nodeTypes = append(nodeTypes, nodeType)
	}

	sort.Slice(nodeTypes, func(i, j int) bool {
		return a.NodeTypeStats[nodeTypes[i]] > a.NodeTypeStats[nodeTypes[j]]
	})

	for _, nodeType := range nodeTypes {
		count := a.NodeTypeStats[nodeType]
		stats[nodeType] = NodeTypeStats{
			Count:      count,
			Percentage: float64(count) / float64(totalNodes) * 100,
		}
	}

	return NodeStatistics{
		TotalNodes: totalNodes,
		TypeStats:  stats,
	}
}

// PrintNodeTypeStatistics 打印节点类型统计信息，并可选择保存到JSON文件
func (a *GoCodeScalpel) PrintNodeTypeStatistics(saveJSON bool, outputPath ...string) {
	stats := a.GetNodeTypeStatistics()

	fmt.Println("\n节点类型统计:")
	fmt.Println(strings.Repeat("-", 40))

	for nodeType, info := range stats.TypeStats {
		fmt.Printf("%-30s %6d (%5.1f%%)\n", nodeType, info.Count, info.Percentage)
	}

	fmt.Println(strings.Repeat("-", 40))
	fmt.Printf("总节点数: %d\n", stats.TotalNodes)

	if saveJSON {
		// 确定输出路径
		jsonOutputPath := ""
		if len(outputPath) > 0 && outputPath[0] != "" {
			// 使用提供的输出路径
			jsonOutputPath = outputPath[0]
		} else {
			// 生成默认输出文件名
			baseName := filepath.Base(a.FilePath)
			fileName := strings.TrimSuffix(baseName, filepath.Ext(baseName))
			jsonOutputPath = fileName + "_node_stats.json"
		}

		// 写入JSON文件
		jsonData, err := json.MarshalIndent(stats, "", "  ")
		if err != nil {
			fmt.Printf("生成JSON失败: %v\n", err)
			return
		}

		// 确保输出目录存在
		outputDir := filepath.Dir(jsonOutputPath)
		if outputDir != "." && outputDir != "" {
			if err := os.MkdirAll(outputDir, 0755); err != nil {
				fmt.Printf("创建输出目录失败: %v\n", err)
				return
			}
		}

		err = os.WriteFile(jsonOutputPath, jsonData, 0644)
		if err != nil {
			fmt.Printf("保存JSON文件失败: %v\n", err)
			return
		}

		fmt.Printf("\n节点统计信息已保存到: %s\n", jsonOutputPath)
	}
}

// GetNodeText 获取节点的文本内容
func (a *GoCodeScalpel) GetNodeText(node *tree_sitter.Node) string {
	return a.SourceCode[node.StartByte():node.EndByte()]
}

// FindNodesByType 查找指定类型的所有节点
func (a *GoCodeScalpel) FindNodesByType(nodeType string) []*tree_sitter.Node {
	var result []*tree_sitter.Node

	var traverse func(*tree_sitter.Node)
	traverse = func(node *tree_sitter.Node) {
		if node.Kind() == nodeType {
			result = append(result, node)
		}

		for i := 0; i < int(node.ChildCount()); i++ {
			child := node.Child(uint(i))
			if child != nil {
				traverse(child)
			}
		}
	}

	traverse(a.RootNode)

	// 按照节点在源码中的起始位置排序
	sort.Slice(result, func(i, j int) bool {
		return result[i].StartByte() < result[j].StartByte()
	})

	return result
}

// GetNodesByType 获取源文件中指定类型的所有原始节点列表
func (a *GoCodeScalpel) GetNodesByType(nodeType string) []*tree_sitter.Node {
	return a.FindNodesByType(nodeType)
}

// ParseStructFields 解析结构体字段
func (a *GoCodeScalpel) ParseStructFields(structNode *tree_sitter.Node) []StructField {
	fields := []StructField{}

	// 查找结构体字段声明列表
	var fieldDeclList *tree_sitter.Node
	for i := 0; i < int(structNode.ChildCount()); i++ {
		child := structNode.Child(uint(i))
		if child != nil && child.Kind() == "field_declaration_list" {
			fieldDeclList = child
			break
		}
	}

	if fieldDeclList == nil {
		return fields
	}

	// 遍历字段声明
	for i := 0; i < int(fieldDeclList.ChildCount()); i++ {
		child := fieldDeclList.Child(uint(i))
		if child != nil && child.Kind() == "field_declaration" {
			fieldName := ""
			fieldType := ""
			fieldComment := ""

			// 查找字段名称
			for j := 0; j < int(child.ChildCount()); j++ {
				nameNode := child.Child(uint(j))
				if nameNode != nil && nameNode.Kind() == "field_identifier" {
					fieldName = a.GetNodeText(nameNode)
					break
				}
			}

			// 查找字段类型
			for j := 0; j < int(child.ChildCount()); j++ {
				typeNode := child.Child(uint(j))
				if typeNode != nil && (typeNode.Kind() == "type_identifier" ||
					typeNode.Kind() == "pointer_type" ||
					typeNode.Kind() == "array_type" ||
					typeNode.Kind() == "qualified_type") {
					fieldType = a.GetNodeText(typeNode)
					break
				}
			}

			// 查找字段注释
			for j := 0; j < int(child.ChildCount()); j++ {
				commentNode := child.Child(uint(j))
				if commentNode != nil && commentNode.Kind() == "comment" {
					fieldComment = a.GetNodeText(commentNode)
					break
				}
			}

			fields = append(fields, StructField{
				Name:     fieldName,
				TypeName: fieldType,
				Comment:  fieldComment,
			})
		}
	}

	return fields
}

// 查找指定类型的第一个子节点
func findChildByKind(node *tree_sitter.Node, kind string) *tree_sitter.Node {
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(uint(i))
		if child != nil && child.Kind() == kind {
			return child
		}
	}
	return nil
}

// FindFirstDescendantByKind 递归查找指定类型的第一个子孙节点
func FindFirstDescendantByKind(node *tree_sitter.Node, kind string) *tree_sitter.Node {
	// 先检查直接子节点
	if found := findChildByKind(node, kind); found != nil {
		return found
	}

	// 如果直接子节点中没有找到，则递归检查每个子节点的子孙节点
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(uint(i))
		if child != nil {
			if found := FindFirstDescendantByKind(child, kind); found != nil {
				return found
			}
		}
	}

	return nil
}

func FindDescendantsByKind(node *tree_sitter.Node, kind string) []*tree_sitter.Node {
	var results []*tree_sitter.Node

	var traverse func(*tree_sitter.Node) // 这种闭包函数的有点是
	traverse = func(n *tree_sitter.Node) {
		// 检查当前节点本身是否可以匹配
		if n.Kind() == kind {
			results = append(results, n)
		}

		// 递归检查所有子节点
		for i := 0; i < int(n.ChildCount()); i++ {
			child := n.Child(uint(i))
			if child != nil {
				traverse(child)
			}
		}
	}

	traverse(node)
	return results
}

// 查找多种可能类型的第一个子节点

// 处理单个字段声明，返回所有字段信息
// 这个是用来处理一个"field_declaration"节点的。
func ExtractFieldDeclarationInfo(analyzer *GoCodeScalpel, fieldDecl *tree_sitter.Node) []FieldDeclarationInfo {
	// 这段代码就可以优化一下，变成FindDescendantsByKind
	var results []FieldDeclarationInfo

	// 抽象了一下实现, 把它提取到如下的实现。
	fieldIdentifiers := FindDescendantsByKind(fieldDecl, "field_identifier")

	// var fieldIdentifiers []*tree_sitter.Node
	// for j := 0; j < int(fieldDecl.ChildCount()); j++ {
	// 	node := fieldDecl.Child(uint(j))
	// 	if node != nil && node.Kind() == "field_identifier" {
	// 		fieldIdentifiers = append(fieldIdentifiers, node)
	// 	}
	// }

	// 查找类型信息
	var typeIdent, packageIdent string

	// 查找类型标识符
	typeIdentNode := FindFirstDescendantByKind(fieldDecl, "type_identifier")
	if typeIdentNode != nil {
		typeIdent = analyzer.GetNodeText(typeIdentNode)
	}

	// 查找包标识符
	packageIdentNode := FindFirstDescendantByKind(fieldDecl, "package_identifier")
	if packageIdentNode != nil {
		packageIdent = analyzer.GetNodeText(packageIdentNode)
	}

	// 为每个字段标识符创建一个 FieldDeclarationInfo
	for _, fieldIdentNode := range fieldIdentifiers {
		results = append(results, FieldDeclarationInfo{
			Text:              analyzer.GetNodeText(fieldDecl),
			FieldIdentifier:   analyzer.GetNodeText(fieldIdentNode),
			PackageIdentifier: packageIdent,
			TypeIdentifier:    typeIdent,
		})
	}

	return results
}

// 这个函数是针对一个typeDeclaration类型的节点，然后把它的内容提取出来, 返回的必然是一个TypeDeclarationInfo
func ExtractTypeDeclarationInfo(analyzer *GoCodeScalpel, typeDecl *tree_sitter.Node) TypeDeclarationInfo {
	var FieldDeclarationInfoList []FieldDeclarationInfo
	// var MethodInfoList []FunctionInfo
	var TypeIdentifier string

	// 这个第一个type_identifier一定是typeDeclaration的identifier。
	// 而非下面那些FieldDeclaration的identifier。
	typeIdentNode := FindFirstDescendantByKind(typeDecl, "type_identifier")
	if typeIdentNode != nil {
		TypeIdentifier = analyzer.GetNodeText(typeIdentNode)
	}
	// 然后找到所有的FieldDeclarationNode

	FieldDeclNodes := FindDescendantsByKind(typeDecl, "field_declaration")
	for _, fieldDeclNode := range FieldDeclNodes {
		// 注意这边的展开操作符。
		FieldDeclarationInfoList = append(FieldDeclarationInfoList, ExtractFieldDeclarationInfo(analyzer, fieldDeclNode)...)
	}
	return TypeDeclarationInfo{ // 那个字段如果不写, 那么那个字段就是默认为空。
		TypeIdentifier:           TypeIdentifier,
		FieldDeclarationInfoList: FieldDeclarationInfoList,
	}
}
