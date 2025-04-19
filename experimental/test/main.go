package main

import (
	"fmt"
	"log"
	"os"

	"github.com/BurntSushi/toml"
	tree_sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_go "github.com/tree-sitter/tree-sitter-go/bindings/go"
)

const toml_path string = "/Users/quboliu/JieziSpace/code-scalpel/pkg/surgeon/go/querystrings/struct_declaration.toml"
const query_version string = "struct_v7"

// const target_path = "/Users/quboliu/JieziSpace/code-scalpel/testdata/hash_join_v2.go"
const target_path = "/Users/quboliu/JieziSpace/code-scalpel/experimental/test/hash_join_struct.go"

func queryFunctionCalls() {
	Parser := tree_sitter.NewParser()
	Parser.SetLanguage(
		tree_sitter.NewLanguage(tree_sitter_go.Language()),
	)

	sourceCode, err := os.ReadFile(target_path)
	if err != nil {
		log.Printf("读取文件失败: %v", err)
		return
	}
	// fmt.Println(string(sourceCode))
	readCallback := func(offset int, position tree_sitter.Point) []byte {
		return sourceCode[offset:]
	}

	tree := Parser.ParseWithOptions(readCallback, nil, nil)
	rootNode := tree.RootNode()
	fmt.Printf("函数节点的S表达式:\n%s\n", rootNode.ToSexp())
	// fmt.Printf(FormatSexp(rootNode.ToSexp()))
	// 这是一个带有两个Capture的queryString。

	// 用来捕捉方法声明的。
	// 难道要每一种函数类型都写一个query吗。那这个算法也太蠢了。
	// 注意：这个 @method.signature 捕获的是整个 method_declaration 节点
	// 你需要在 Go 代码中处理这个节点以排除 body 部分
	// 正确的查询：将 @method.signature 和 @function.signature 放在匹配节点模式的末尾

	tomlFilePath := toml_path // TOML 文件路径

	// 1. 读取 TOML 文件内容
	tomlBytes, err := os.ReadFile(tomlFilePath)
	if err != nil {
		// 如果文件读取失败，记录致命错误并退出
		log.Fatalf("Error reading TOML file '%s': %v", tomlFilePath, err)
	}

	// 2. 创建一个 map 来存储解析后的查询
	//   键是 TOML 文件中的查询名称 (如 "method_v1")
	//   值是对应的查询字符串
	var queries map[string]string

	// 3. 解析 TOML 数据
	//   toml.Unmarshal 会将 TOML 字节解析到提供的 Go 变量中
	//   因为我们的 TOML 顶层就是 key = value 的形式，可以直接解析到 map[string]string
	if err := toml.Unmarshal(tomlBytes, &queries); err != nil {
		// 如果解析失败，记录致命错误并退出
		log.Fatalf("Error unmarshalling TOML data from '%s': %v", tomlFilePath, err)
	}
	queryString := queries[query_version]
	query, qerr := tree_sitter.NewQuery(Parser.Language(), queryString)
	if qerr != nil {
		log.Printf("创建查询: %v", qerr)
		return
	}
	defer query.Close()

	qc := tree_sitter.NewQueryCursor()
	defer qc.Close()

	// 1. 使用 Matches 获取迭代器
	matchesIter := qc.Matches(query, rootNode, sourceCode)

	// 获取捕获名称，以便后续打印更有意义的信息（可选）
	captureNames := query.CaptureNames() // 假设 Query 类型有 CaptureNames() 方法
	// NOTE: 我理解就是按照所有的@的从上到下的顺序来的, 形成一个列表，然后去重, 形成的这个index。
	fmt.Printf("看一眼所有的captureNames, 它的index是什么逻辑: %v\n", captureNames)
	// 2. 迭代 Matches
	//    注意：根据你使用的库版本，可能是 match := matchesIter.Next()
	//    或者 match, exists := matchesIter.NextMatch()
	//    这里我们采用类似原始代码的风格，假设 Next() 返回 *QueryMatch
	match := matchesIter.Next() // <--- 调用 Matches 迭代器的 Next 方法
	matchCounter := 0           // 用于计数我们处理了多少个 Match

	for match != nil { // 循环直到没有更多的 Match
		fmt.Println("------------------------")
		fmt.Printf("Processing Match %d (Pattern Index: %d)\n", matchCounter, match.PatternIndex)

		// 3. 处理当前 Match 内的所有 Captures
		capturesInThisMatch := match.Captures // 获取这个匹配的所有捕获
		fmt.Println("看一眼match.PatternIndex是啥: ", match.PatternIndex)
		fmt.Printf("Number of captures in this match: %d\n", len(capturesInThisMatch))
		fmt.Println("Nodes captured in this match:")

		// 4. 遍历当前 Match 的所有 Capture
		for i, capture := range capturesInThisMatch {
			// fmt.Print("===========================看看这个NodesForCaptureIndex()方法是干啥用的=======================================\n")
			// nodes := match.NodesForCaptureIndex(uint(capture.Index))
			// for _, n := range nodes {
			// 	fmt.Println(n.Kind(), "*******", n.Utf8Text(sourceCode))
			// }
			// fmt.Println("==================================================================\n")
			node := capture.Node
			// 获取捕获名称（如果需要）
			captureName := "unknown"
			if int(capture.Index) < len(captureNames) {
				captureName = captureNames[capture.Index]
			}

			fmt.Printf(
				"  Capture %d (Name: @%s, Index: %d, Kind: %s): %s\n",
				i,                         // 捕获在当前 Match 列表中的序号
				captureName,               // 捕获的名称 (来自查询)
				capture.Index,             // 捕获在查询定义中的全局索引
				node.Kind(),               // 节点类型
				node.Utf8Text(sourceCode), // 节点内容
				// 如果没有 Content 方法，使用 node.Utf8Text(sourceCode)
			)
		}

		matchCounter++
		match = matchesIter.Next() // 获取下一个 Match
	}

	fmt.Println("========================")
	fmt.Printf("Finished processing. Found %d matches in total.\n", matchCounter)
}

func main() {
	queryFunctionCalls()
}
