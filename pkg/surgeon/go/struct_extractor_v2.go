package goscalpel

import (
	"fmt"
	"log"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// TODO: 这个后续也可以给它搞成一个配置文件，我觉得没有问题。
const toml_path string = "../querystrings/imports.toml"
const query_version string = "import_v3"

// 一个type 主要有三种基本结构组成, 标识符, Field字段名, 方法
type FieldDeclarationInfo_v2 struct {
	Text              string `json:"text"`
	FieldIdentifier   string `json:"field_identifier"`
	PackageIdentifier string `json:"package_identifier"`
	TypeIdentifier    string `json:"type_identifier"`
}
type StructDeclarationInfo_v2 struct {
	TypeIdentifier           string                  `json:"type_identifier"`
	FieldDeclarationInfoList []FieldDeclarationInfo  `json:"field_info_list"`
	MethodInfoList           []MethodDeclarationInfo `json:"method_info_list"`
}

// 提供一个包内函数，用于设置MethodInfoList, 参数就很简单的接受一个[]MethodDeclarationInfo就行。
// SetMethods 设置类型声明的方法列表
// 有v2也可以正好说明有同名变量。没什么好说的。
func (t *TypeDeclarationInfo) SetMethods_v2(methods []MethodDeclarationInfo) {
	t.MethodInfoList = methods
}

// 这个函数是针对一个typeDeclaration类型的节点，然后把它的内容提取出来, 返回的必然是一个TypeDeclarationInfo
// TODO: 这个函数是可以优化的，所有的我需要的类型，基本上都走这个函数的逻辑，那么意味着可以再封装一层，把这个底层逻辑再往下埋一点。
func ExtractStructDeclarationInfo(
	queryString string,
	gocodeScalpel *GoCodeScalpel, // TODO: 为什么这样换行写的时候，屁股一定要加一个逗号?这是什么语法。
) *StructDeclarationInfo_v2 {

	query, qerr := tree_sitter.NewQuery(gocodeScalpel.Language, queryString)
	if qerr != nil {
		log.Fatalf("创建query失败: %v", qerr)
	}
	defer query.Close()                  // 这个是官方文档中特意叮嘱的。
	captureNames := query.CaptureNames() // 这个是捕获到的名称, 也是我真正想要的东西的锚点，算是一个标记。

	qc := tree_sitter.NewQueryCursor()
	defer qc.Close()

	// qm不是一个指针, 所以它无论如何是不为空的。
	qms := qc.Matches(query, gocodeScalpel.RootNode, gocodeScalpel.SourceCode)
	qm := qms.Next()
	if qm == nil { // 这边提前判断一遍是为了多一个日志信息。
		log.Println("没有找到匹配的节点")
		return nil
	}
	// 在这里的路逻辑，一个qm就应该对应一个typeDeclaration

	// 下面这个逻辑只是为了调试输出, 其实没啥用。
	for qm != nil {
		pattern_index, capturesInqm := qm.PatternIndex, qm.Captures
		fmt.Println("pattern_index: ", pattern_index)
		// 首先要明确, captureName是我们在query中用@符号标注起来的部分。
		// 下面这个i是当前match中的capture的索引, 每一个capture表示一个captureName的结果,一个captureName有多个captre与之对应。
		for i, capture := range capturesInqm {
			// 这个index,就表示当前这个capture是对应于哪个captureName, 一个capture对应一个节点。
			// 那么这个逻辑就理的很清晰了。
			index, node := capture.Index, capture.Node // 一个capture就这俩属性。
			capName := "unknown"
			if int(index) < len(captureNames) {
				capName = captureNames[index] // 也就是说capture.Index是和query里面的是对应的。
			}
			// 下面就是字段映射环节。
			// 由于它这个匹配的逻辑的问题, captureNames中有的字段, 在实际的Captures中不一定存在。
			fmt.Printf(
				"  Capture %d (Name: @%s, Index: %d, Kind: %s): %s\n",
				i,                                       // 捕获在当前 Match 列表中的序号
				capName,                                 // 捕获的名称 (来自查询)
				capture.Index,                           // 捕获在查询定义中的全局索引
				node.Kind(),                             // 节点类型
				node.Utf8Text(gocodeScalpel.SourceCode), // 节点内容
			)
		}
		qm = qms.Next()
	}
}

// 这个做填充的时候，有一个核心的逻辑就是，"它那个填充是按照顺序的"。
/*
所以逻辑就是, 抽调出固定不变的部分:
@struct.type_identifier代表结构体是唯一的。
@field.declaration代表一整条声明, 个数是固定的。
	@field.type_full 也不见的是比如存在, 譬如a, b int
	@field.identifier 不一定存在， 譬如嵌入是字段
	@

*/
func match2info(queryNames []string, qm *tree_sitter.QueryMatch) *StructDeclarationInfo_v2 {
	// 这个name就是querystring中把@符号去掉之后的全部文本, 包含那个点符号
	capturesInqm := qm.Captures // 一个Captures对应一套queryNames
	// TODO: queryMatch类型里面有一个NodesForCaptureIndex()的方法, 记得用一下。
	var name2index map[string]int
	for i, capName := range queryNames {
		name2index[capName] = i
	}
}
