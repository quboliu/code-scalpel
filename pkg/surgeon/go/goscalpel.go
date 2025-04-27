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

// GoCodeScalpel 是 Go 代码分析器
type GoCodeScalpel struct {
	FilePath      string                `json:"file_path"`
	SourceCode    []byte                `json:"source_code"`
	Parser        *tree_sitter.Parser   `json:"parser"`
	Tree          *tree_sitter.Tree     `json:"tree"`
	RootNode      *tree_sitter.Node     `json:"root_node"`
	NodeTypeStats map[string]int        `json:"node_type_stats"`
	OutputDir     string                `json:"output_dir"`
	Language      *tree_sitter.Language `json:"language"`
}

// NewGoCodeScalpel 创建一个新的 Go 代码分析器
func NewGoCodeScalpel(filePath string) (*GoCodeScalpel, error) {
	analyzer := &GoCodeScalpel{
		FilePath:      filePath,
		NodeTypeStats: make(map[string]int),
		// Structs:       make(map[string]*StructInfo),
		// Methods:       make(map[string][]MethodDeclarationInfo),
	}

	// 设置解析器
	analyzer.Parser = tree_sitter.NewParser()
	analyzer.Parser.SetLanguage(
		tree_sitter.NewLanguage(tree_sitter_go.Language()),
	)
	analyzer.Language = analyzer.Parser.Language()

	// 读取文件
	sourceCode, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("读取文件失败: %v", err)
	}
	// TODO: 这个sourceCode是[]byte类型的切片, 想要string的话自己去转。
	analyzer.SourceCode = sourceCode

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

func (a *GoCodeScalpel) SetOutputDir(outputDir string) {
	a.OutputDir = outputDir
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
func (a *GoCodeScalpel) PrintNodeTypeStatistics(
	saveJSON bool,
	console bool,
	outputPath ...string,
) {
	stats := a.GetNodeTypeStatistics()

	// fmt.Println("\n节点类型统计:")
	// fmt.Println(strings.Repeat("-", 40))
	if console {
		for nodeType, info := range stats.TypeStats {
			fmt.Printf(
				"%-30s %6d (%5.1f%%)\n",
				nodeType,
				info.Count,
				info.Percentage,
			)
		}
	}

	// fmt.Println(strings.Repeat("-", 40))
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
			// 这边的这个err有一个变量遮蔽的问题，但是我觉得这个其实不算是个问题。
			if mkdirErr := os.MkdirAll(outputDir, 0755); mkdirErr != nil {
				fmt.Printf("创建输出目录失败: %v\n", mkdirErr)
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
// 如果节点为nil或者位置信息无效，将返回空字符串并记录错误
func (a *GoCodeScalpel) GetNodeText(node *tree_sitter.Node) string {
	if node == nil {
		fmt.Printf("警告: 尝试获取nil节点的文本内容\n")
		return ""
	}

	startByte := node.StartByte()
	endByte := node.EndByte()

	// 检查位置信息是否有效
	if startByte < 0 || endByte < 0 || startByte > endByte {
		fmt.Printf("警告: 节点位置信息无效 [类型: %s, 起始位置: %d, 结束位置: %d]\n",
			node.Kind(), startByte, endByte)
		return ""
	}

	// 检查位置是否超出源代码范围
	if uint(len(a.SourceCode)) < endByte {
		fmt.Printf("警告: 节点位置超出源代码范围 [类型: %s, 结束位置: %d, 源码长度: %d]\n",
			node.Kind(), endByte, len(a.SourceCode))
		return ""
	}

	return string(a.SourceCode)[startByte:endByte]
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

// TODO: 继续实现, 把这个功能放到这里，目前来说是最合理的。
// func (a *GoCodeScalpel) BuildStructWithMethod(typeInfo *TypeDeclarationInfo_v2, methodsByReceiver map[string][]MethodDeclarationInfo) {
// 	typeInfo.SetMethods(methodsByReceiver[typeInfo.TypeIdentifier])
// }

// TODO: 继续实现, 把这个功能放到这里，目前来说是最合理的。
//
//	func (a *GoCodeScalpel) BuildStructWithMethod_v2(structInfo *StructDeclarationInfo_v2, methodsByReceiver *map[string][]MethodDeclarationInfo_v2) {
//		// fmt.Println("已经接收methodsByReceiver, 每个结构的方法个数如下: ")
//		// for key, value := range *methodsByReceiver {
//		// 	fmt.Printf("类型: %s, 方法个数: %d\n", key, len(value))
//		// }
//		// 这个mapper传到这边也都还是有值的啊。
//		fmt.Println("莫非罪魁祸首是它, len((*methodsByReceiver)[structInfo.TypeIdentifier])", len((*methodsByReceiver)[structInfo.TypeIdentifier]))
//		structInfo.SetMethods_v3((*methodsByReceiver)[structInfo.TypeIdentifier])
//	}
func (a *GoCodeScalpel) BuildStructWithMethod_v3(structInfo *StructDeclarationInfo_v2, methodsByReceiver *map[string][]string) {
	// fmt.Println("已经接收methodsByReceiver, 每个结构的方法个数如下: ")
	// for key, value := range *methodsByReceiver {
	// 	fmt.Printf("类型: %s, 方法个数: %d\n", key, len(value))
	// }
	// 这个mapper传到这边也都还是有值的啊。
	fmt.Println("莫非罪魁祸首是它, len((*methodsByReceiver)[structInfo.TypeIdentifier])", len((*methodsByReceiver)[structInfo.TypeIdentifier]))
	structInfo.SetMethods_v3((*methodsByReceiver)[structInfo.TypeIdentifier])
}
