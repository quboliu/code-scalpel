package main

import (
	"fmt"
	"os"
	goscalpel "scalpel/pkg/analyzer/go"
	printer "scalpel/pkg/printer"
)

func main() {
	if len(os.Args) < 3 {
		fmt.Println("用法: go run tidb_hash_join_parser_v1.go -- <go_file_path> [output_json_path]")
		os.Exit(1)
	}

	filePath := os.Args[2]
	if _, err := os.Stat(filePath); os.IsNotExist(err) {
		fmt.Printf("错误: 文件 '%s' 不存在\n", filePath)
		os.Exit(1)
	}

	analyzer, err := goscalpel.NewGoCodeAnalyzer(filePath)
	if err != nil {
		fmt.Printf("创建分析器失败: %v\n", err)
		os.Exit(1)
	}

	// 打印树结构
	if err := os.Remove("data/output/tree_from_root_node.txt"); err == nil || os.IsNotExist(err) {
		printer.PrintTreeStructure(
			analyzer.RootNode,
			analyzer.SourceCode,
			"",
			true,
			"data/output/tree_from_root_node.txt",
			true,
			10,
		)
	}

	// 打印节点类型统计
	if err := os.Remove("data/output/node_type_statistics.txt"); err == nil || os.IsNotExist(err) {
		analyzer.PrintNodeTypeStatistics(true, "data/output/node_type_statistics.txt")
	}
	// 获取类型声明节点
	typeDeclarationNodes := analyzer.GetNodesByType("type_declaration")
	fmt.Println(len(typeDeclarationNodes))

	if len(typeDeclarationNodes) > 0 {
		if err := os.Remove("data/output/tree_type_declaration_node[0].txt"); err == nil ||
			os.IsNotExist(err) {
			printer.PrintTreeStructure(
				typeDeclarationNodes[0],
				analyzer.SourceCode,
				"",
				true,
				"data/output/tree_type_declaration_node[0].txt",
				true,
				10,
			)
		}
	}
}
