package main

import (
	"fmt"
	"log"
	"os"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_go "github.com/tree-sitter/tree-sitter-go/bindings/go"
)

func queryFunctionCalls() {
	Parser := tree_sitter.NewParser()
	Parser.SetLanguage(
		tree_sitter.NewLanguage(tree_sitter_go.Language()),
	)

	sourceCode, err := os.ReadFile("./testdata.go.data")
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
	// fmt.Printf("函数节点的S表达式:\n%s\n", rootNode.ToSexp())
	// fmt.Printf(FormatSexp(rootNode.ToSexp()))
	// 这是一个带有两个Capture的queryString。

	// 用来捕捉方法声明的。
	// 难道要每一种函数类型都写一个query吗。那这个算法也太蠢了。
	queryString := `
	(method_declaration
		receiver: (parameter_list
			(parameter_declaration
			name: (identifier)? @receiver.name
			type: [
				(pointer_type
				(type_identifier) @receiver.type)
				(type_identifier) @receiver.type
			]
			)
		) @receiver
		name: (field_identifier) @method.name
		parameters: (parameter_list
			(parameter_declaration
			name: (identifier)? @param.name
			type: (_) @param.type
			)*
		)? @params
		result: (parameter_list
			(parameter_declaration
			name: (identifier)? @result.name
			type: (_) @result.type
			)*
		)? @results
	)
	`
	query, qerr := tree_sitter.NewQuery(Parser.Language(), queryString)
	if qerr != nil {
		log.Printf("创建查询: %v", qerr)
		return
	}
	defer query.Close()

	qc := tree_sitter.NewQueryCursor()
	defer qc.Close()

	// 梳理一下：Caputres ——> match ——> capture ——> Node之间的逻辑关系
	captures := qc.Captures(query, rootNode, sourceCode)
	// 看看queryCaptures中的text数组。
	// fmt.Println(string(captures.text))
	// TODO: 这里的一个index和一个match代表啥意思。
	match, index := captures.Next()
	for ; match != nil; match, index = captures.Next() {
		fmt.Println("------------------------")
		// fmt.Printf("这是一个match: %v\n", *match)
		// TODO: 
		capture := match.Captures // 这个是一个capture
		fmt.Printf("看一下第%d个match的长度:%d\n", index, len(capture))
		fmt.Printf("看一下第%d个capture的所有node", index)
		for i := 0; i < len(capture); i++ {
			node := capture[i].Node
			fmt.Printf(
				"node %d (%s): %s\n",
				i,
				node.Kind(),
				node.Utf8Text(sourceCode),
			)
		}
	}
}

func main() {
	queryFunctionCalls()
}
