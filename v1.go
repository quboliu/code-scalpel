package main

import (
	"encoding/json"
	"fmt"
	"io/ioutil"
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
type StructInfo struct {
	Name    string        `json:"name"`
	Fields  []StructField `json:"fields"`
	Methods []FunctionInfo `json:"methods"`
	Comment string        `json:"comment"`
}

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

// NodeTypeStats 表示节点类型统计信息
type NodeTypeStats struct {
	Count      int     `json:"count"`
	Percentage float64 `json:"percentage"`
}

// NodeStatistics 表示节点统计信息
type NodeStatistics struct {
	TotalNodes int                    `json:"total_nodes"`
	TypeStats  map[string]NodeTypeStats `json:"type_stats"`
}

// GoCodeAnalyzer 是 Go 代码分析器
type GoCodeAnalyzer struct {
	FilePath         string
	SourceCode       string
	Parser           *tree_sitter.Parser
	Tree             *tree_sitter.Tree
	RootNode         *tree_sitter.Node
	NodeTypeStats    map[string]int
	Structs          map[string]*StructInfo
	Methods          map[string][]FunctionInfo
	StandaloneFuncs  []FunctionInfo
}

// NewGoCodeAnalyzer 创建一个新的 Go 代码分析器
func NewGoCodeAnalyzer(filePath string) (*GoCodeAnalyzer, error) {
	analyzer := &GoCodeAnalyzer{
		FilePath:      filePath,
		NodeTypeStats: make(map[string]int),
		Structs:       make(map[string]*StructInfo),
		Methods:       make(map[string][]FunctionInfo),
	}

	// 设置解析器
	analyzer.Parser = tree_sitter.NewParser()
	analyzer.Parser.SetLanguage(tree_sitter_go.GetLanguage())

	// 读取文件
	sourceCode, err := ioutil.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("读取文件失败: %v", err)
	}
	analyzer.SourceCode = string(sourceCode)

	// 解析代码
	analyzer.Tree = analyzer.Parser.Parse(nil, []byte(analyzer.SourceCode))
	analyzer.RootNode = analyzer.Tree.RootNode()

	// 统计节点类型
	analyzer.countNodeTypes()

	return analyzer, nil
}

// countNodeTypes 统计AST中所有类型的节点数量
func (a *GoCodeAnalyzer) countNodeTypes() {
	// 函数是一等公民 Note: 这里不是不需要返回值类型作为函数类型的一部分，而是这个函数正好没有。
	// 如果有返回值，是这种形式: var traverse func(*tree_sitter.Node) int
	var traverse func(*tree_sitter.Node)
	traverse = func(node *tree_sitter.Node) {  // Note: Go语言中的闭包用法。这个也要学会并掌握。
		nodeType := node.Kind()
		a.NodeTypeStats[nodeType]++
		
		for i := 0; i < int(node.ChildCount()); i++ {
			child := node.Child(i)
			if child != nil {
				traverse(child)
			}
		}
	}
	traverse(a.RootNode)
}

// GetNodeTypeStatistics 获取节点类型统计的详细信息
func (a *GoCodeAnalyzer) GetNodeTypeStatistics() NodeStatistics {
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
func (a *GoCodeAnalyzer) PrintNodeTypeStatistics(saveJSON bool) {
	stats := a.GetNodeTypeStatistics()
	
	fmt.Println("\n节点类型统计:")
	fmt.Println(strings.Repeat("-", 40))
	
	for nodeType, info := range stats.TypeStats {
		fmt.Printf("%-30s %6d (%5.1f%%)\n", nodeType, info.Count, info.Percentage)
	}
	
	fmt.Println(strings.Repeat("-", 40))
	fmt.Printf("总节点数: %d\n", stats.TotalNodes)
	
	if saveJSON {
		// 生成输出文件名
		baseName := filepath.Base(a.FilePath)
		fileName := strings.TrimSuffix(baseName, filepath.Ext(baseName))
		outputPath := fileName + "_node_stats.json"
		
		// 写入JSON文件
		jsonData, err := json.MarshalIndent(stats, "", "  ")
		if err != nil {
			fmt.Printf("生成JSON失败: %v\n", err)
			return
		}
		
		err = ioutil.WriteFile(outputPath, jsonData, 0644)
		if err != nil {
			fmt.Printf("保存JSON文件失败: %v\n", err)
			return
		}
		
		fmt.Printf("\n节点统计信息已保存到: %s\n", outputPath)
	}
}

// GetNodeText 获取节点的文本内容
func (a *GoCodeAnalyzer) GetNodeText(node *tree_sitter.Node) string {
	return a.SourceCode[node.StartByte():node.EndByte()]
}

// FindNodesByType 查找指定类型的所有节点
func (a *GoCodeAnalyzer) FindNodesByType(nodeType string) []*tree_sitter.Node {
	var result []*tree_sitter.Node
	
	var traverse func(*tree_sitter.Node)
	traverse = func(node *tree_sitter.Node) {
		if node.Type() == nodeType {
			result = append(result, node)
		}
		
		for i := 0; i < int(node.ChildCount()); i++ {
			child := node.Child(i)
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
func (a *GoCodeAnalyzer) GetNodesByType(nodeType string) []*tree_sitter.Node {
	return a.FindNodesByType(nodeType)
}

// ParseStructFields 解析结构体字段
func (a *GoCodeAnalyzer) ParseStructFields(structNode *tree_sitter.Node) []StructField {
	fields := []StructField{}
	
	// 查找结构体字段声明列表
	var fieldDeclList *tree_sitter.Node
	for i := 0; i < int(structNode.ChildCount()); i++ {
		child := structNode.Child(i)
		if child != nil && child.Type() == "field_declaration_list" {
			fieldDeclList = child
			break
		}
	}
	
	if fieldDeclList == nil {
		return fields
	}
	
	// 遍历字段声明
	for i := 0; i < int(fieldDeclList.ChildCount()); i++ {
		child := fieldDeclList.Child(i)
		if child != nil && child.Type() == "field_declaration" {
			fieldName := ""
			fieldType := ""
			fieldComment := ""
			
			// 查找字段名称
			for j := 0; j < int(child.ChildCount()); j++ {
				nameNode := child.Child(j)
				if nameNode != nil && nameNode.Type() == "field_identifier" {
					fieldName = a.GetNodeText(nameNode)
					break
				}
			}
			
			// 查找字段类型
			for j := 0; j < int(child.ChildCount()); j++ {
				typeNode := child.Child(j)
				if typeNode != nil && (typeNode.Type() == "type_identifier" || 
					typeNode.Type() == "pointer_type" || 
					typeNode.Type() == "array_type" || 
					typeNode.Type() == "qualified_type") {
					fieldType = a.GetNodeText(typeNode)
					break
				}
			}
			
			// 查找字段注释
			for j := 0; j < int(child.ChildCount()); j++ {
				commentNode := child.Child(j)
				if commentNode != nil && commentNode.Type() == "comment" {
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

// GetCommentBeforeNode 获取节点前的注释
func (a *GoCodeAnalyzer) GetCommentBeforeNode(node *tree_sitter.Node) string {
	lineStart := node.StartPoint().Row
	commentText := ""
	
	// 向上查找注释
	currentLine := lineStart - 1
	for currentLine >= 0 {
		// 这里简化处理，实际上需要更复杂的逻辑来查找特定行的节点
		// 在实际实现中，可能需要遍历整个树来找到位于特定行的注释节点
		commentNodes := a.FindNodesByType("comment")
		for _, commentNode := range commentNodes {
			if commentNode.StartPoint().Row == currentLine {
				commentText = a.GetNodeText(commentNode) + "\n" + commentText
				currentLine--
				break
			}
		}
		currentLine--
	}
	
	return strings.TrimSpace(commentText)
}

// FindStructs 查找所有结构体定义
func (a *GoCodeAnalyzer) FindStructs() []*StructInfo {
	structInfos := []*StructInfo{}
	structNodes := a.FindNodesByType("type_declaration")
	
	for _, structNode := range structNodes {
		// 查找结构体名称
		var nameNode *tree_sitter.Node
		for i := 0; i < int(structNode.ChildCount()); i++ {
			child := structNode.Child(i)
			if child != nil && child.Type() == "type_identifier" {
				nameNode = child
				break
			}
		}
		
		if nameNode == nil {
			continue
		}
		
		structName := a.GetNodeText(nameNode)
		
		// 查找结构体定义
		var structSpecNode *tree_sitter.Node
		for i := 0; i < int(structNode.ChildCount()); i++ {
			child := structNode.Child(i)
			if child != nil && child.Type() == "type_spec" {
				structSpecNode = child
				break
			}
		}
		
		if structSpecNode == nil {
			continue
		}
		
		var structDefNode *tree_sitter.Node
		for i := 0; i < int(structSpecNode.ChildCount()); i++ {
			child := structSpecNode.Child(i)
			if child != nil && child.Type() == "struct_type" {
				structDefNode = child
				break
			}
		}
		
		if structDefNode == nil {
			continue
		}
		
		// 获取结构体注释
		structComment := a.GetCommentBeforeNode(structNode)
		
		// 解析结构体字段
		fields := a.ParseStructFields(structDefNode)
		
		// 存储结构体信息
		structInfo := &StructInfo{
			Name:    structName,
			Fields:  fields,
			Methods: []FunctionInfo{},
			Comment: structComment,
		}
		
		structInfos = append(structInfos, structInfo)
		a.Structs[structName] = structInfo
	}
	
	return structInfos
}

// GetInfoByType 根据节点类型获取相应的结构化信息
func (a *GoCodeAnalyzer) GetInfoByType(nodeType string) interface{} {
	switch nodeType {
	case "type_declaration":
		return a.FindStructs()
	// 可以根据需要添加更多的节点类型和对应的处理函数
	default:
		fmt.Printf("警告: 未找到节点类型 '%s' 的处理函数\n", nodeType)
		return nil
	}
}

// PrintTreeStructure 以树形图格式打印某个节点的树结构
func PrintTreeStructure(node *tree_sitter.Node, sourceCode string, prefix string, isLast bool, outputFile string, compressText bool, maxWords int) {
	// 获取节点文本
	nodeText := ""
	if node != nil {
		start, end := node.StartByte(), node.EndByte()
		if start < uint32(len(sourceCode)) && end <= uint32(len(sourceCode)) {
			nodeText = sourceCode[start:end]
		}
	}
	
	// 如果启用压缩，先进行文本压缩处理
	if compressText {
		// 移除多余的空白字符并分割成单词
		words := strings.Fields(nodeText)
		// 如果设置了 maxWords，则限制单词数量
		if maxWords > 0 && len(words) > maxWords {
			nodeText = strings.Join(words[:maxWords], " ") + "..."
		} else {
			nodeText = strings.Join(words, " ")
		}
	}
	
	line := prefix
	if isLast {
		line += "└── "
	} else {
		line += "├── "
	}
	line += fmt.Sprintf("%s: [%s]", node.Type(), nodeText)
	
	fmt.Println(line)
	
	if outputFile != "" {
		f, err := os.OpenFile(outputFile, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
		if err == nil {
			defer f.Close()
			f.WriteString(line + "\n")
		}
	}
	
	newPrefix := prefix
	if isLast {
		newPrefix += "    "
	} else {
		newPrefix += "│   "
	}
	
	childCount := int(node.ChildCount())
	for i := 0; i < childCount; i++ {
		child := node.Child(i)
		if child != nil {
			PrintTreeStructure(child, sourceCode, newPrefix, i == childCount-1, outputFile, compressText, maxWords)
		}
	}
}

func main() {
	if len(os.Args) < 2 {
		fmt.Println("用法: go run tidb_hash_join_parser.go <go_file_path> [output_json_path]")
		os.Exit(1)
	}
	
	filePath := os.Args[1]
	if _, err := os.Stat(filePath); os.IsNotExist(err) {
		fmt.Printf("错误: 文件 '%s' 不存在\n", filePath)
		os.Exit(1)
	}
	
	analyzer, err := NewGoCodeAnalyzer(filePath)
	if err != nil {
		fmt.Printf("创建分析器失败: %v\n", err)
		os.Exit(1)
	}
	
	// 输出DOT图
	dotFile, err := os.Create("parser_dot_graph.dot")
	if err == nil {
		defer dotFile.Close()
		// 注意：go-tree-sitter 没有直接的 print_dot_graph 方法
		// 这里需要自己实现一个生成 DOT 图的函数
		dotFile.WriteString("digraph tree {\n")
		// 实现 DOT 图生成逻辑...
		dotFile.WriteString("}\n")
	}
	
	// 打印树结构
	if err := os.Remove("root_node.txt"); err == nil || os.IsNotExist(err) {
		PrintTreeStructure(analyzer.RootNode, analyzer.SourceCode, "", true, "root_node.txt", true, 10)
	}
	
	// 打印节点类型统计
	analyzer.PrintNodeTypeStatistics(true)
	
	// 获取类型声明节点
	typeDeclarationNodes := analyzer.GetNodesByType("type_declaration")
	fmt.Println(len(typeDeclarationNodes))
	
	if len(typeDeclarationNodes) > 0 {
		if err := os.Remove("type_declaration_node[0].txt"); err == nil || os.IsNotExist(err) {
			PrintTreeStructure(typeDeclarationNodes[0], analyzer.SourceCode, "", true, "type_declaration_node[0].txt", true, 10)
		}
	}
	
	// 获取结构体信息
	structInfos := analyzer.GetInfoByType("type_declaration").([]*StructInfo)
	if len(structInfos) > 0 {
		fmt.Println(len(structInfos))
		fmt.Println(structInfos[0].Name)
		fmt.Println(structInfos[0].Comment)
	}
}