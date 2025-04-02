/*
 * @Author: quboliu
 * @Date: 2023-03-14 11:03:09
 * @LastEditors: quboliu
 * @LastEditTime: 2023-03-14 11:03:14
 * @Description: TODO: 这个地方有个问题，就是涉及到复杂的对象的时候，它那个单测要怎么测，要怎么写呢。
 */
package main

import (
	"fmt"
	"os"
	goscalpel "scalpel/pkg/analyzer/go"
	gopersist "scalpel/pkg/persist/go"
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

	analyzer, err := goscalpel.NewGoCodeScalpel(filePath)
	if err != nil {
		fmt.Printf("创建分析器失败: %v\n", err)
		os.Exit(1)
	}

	// 打印树结构
	// if err := os.Remove("data/output/tree_from_root_node.txt"); err == nil || os.IsNotExist(err) {
	// 	printer.PrintTreeStructure(
	// 		analyzer.RootNode,
	// 		analyzer.SourceCode,
	// 		"",
	// 		true,
	// 		"data/output/tree_from_root_node.txt",
	// 		true,
	// 		10,
	// 	)
	// }

	// 打印节点类型统计
	// if err := os.Remove("data/output/node_type_statistics.txt"); err == nil || os.IsNotExist(err) {
	// 	analyzer.PrintNodeTypeStatistics(true, "data/output/node_type_statistics.txt")
	// }
	// 获取类型声明节点
	// 这个获取到的是平面的, 因为它这个数是嵌套，可能identifier嵌套idnetifier的。
	// 测试field_declaration的提取:
	/*
	* fieldDeclarationNodes := analyzer.GetNodesByType("field_declaration")
	* field_declaration_info := goscalpel.ExtractFieldDeclarationInfo(analyzer, fieldDeclarationNodes[0])
	* fmt.Println(analyzer.GetNodeText(fieldDeclarationNodes[0]))
	* fmt.Printf("%+v\n", field_declaration_info) // 这个field_declaration_info是一个结构体数组, 不要忘了对其进行拆包。
	 */

	// 测试type_declaration的提取:
	typeDeclarationNodes := analyzer.GetNodesByType("type_declaration")
	type_declaration_info := goscalpel.ExtractTypeDeclarationInfo(analyzer, typeDeclarationNodes[0])
	// fmt.Println(analyzer.GetNodeText(typeDeclarationNodes[0]))
	// fmt.Printf("%+v\n", type_declaration_info) // 这个type_declaration_info是一个结构体数组, 不要忘了对其进行拆包。
	gopersist.PrettyPrint(type_declaration_info, "    ")
	// // 测试一下GetNodeText函数
	// fmt.Println("测试一下GetNodeText函数")
	// fmt.Println(analyzer.GetNodeText(typeDeclarationNodes[0]))

	// if len(typeDeclarationNodes) > 0 {
	// 	if err := os.Remove("data/output/tree_type_declaration_node[0].txt"); err == nil ||
	// 		os.IsNotExist(err) {
	// 		printer.PrintTreeStructure(
	// 			typeDeclarationNodes[0],
	// 			analyzer.SourceCode,
	// 			"",
	// 			true,
	// 			"data/output/tree_type_declaration_node[0].txt",
	// 			true,
	// 			10,
	// 		)
	// 	}
	// }
}
