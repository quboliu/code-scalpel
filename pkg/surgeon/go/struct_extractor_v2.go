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
	TypeIdentifier           string                    `json:"type_identifier"`
	FieldDeclarationInfoList []FieldDeclarationInfo_v2 `json:"field_info_list"`
	MethodInfoList           []string                  `json:"method_info_list"` // TODO: 靠, 根源在这儿。
}

// 提供一个包内函数，用于设置MethodInfoList, 参数就很简单的接受一个[]MethodDeclarationInfo就行。
// SetMethods 设置类型声明的方法列表
// 有v2也可以正好说明有同名变量。没什么好说的。
//
//	func (t *StructDeclarationInfo_v2) SetMethods_v2(methods []MethodDeclarationInfo_v2) {
//		// 一传到这里面就是空, 太奇怪了。
//		fmt.Printf("正在为类型%v设置方法集\n", t.TypeIdentifier)
//		fmt.Printf("类型%v有%d个方法\n", t.TypeIdentifier, len(methods))
//		t.MethodInfoList = methods
//	}
func (t *StructDeclarationInfo_v2) SetMethods_v3(methods []string) {
	// 一传到这里面就是空, 太奇怪了。
	fmt.Printf("正在为类型%v设置方法集\n", t.TypeIdentifier)
	fmt.Printf("类型%v有%d个方法\n", t.TypeIdentifier, len(methods))
	t.MethodInfoList = methods
}

// 这个函数是针对一个typeDeclaration类型的节点，然后把它的内容提取出来, 返回的必然是一个TypeDeclarationInfo
// TODO: 这个函数是可以优化的，所有的我需要的类型，基本上都走这个函数的逻辑，那么意味着可以再封装一层，把这个底层逻辑再往下埋一点。
func ExtractStructDeclarationInfo(
	queryString string,
	gocodeScalpel *GoCodeScalpel, // TODO: 为什么这样换行写的时候，屁股一定要加一个逗号?这是什么语法。
) []*StructDeclarationInfo_v2 {
	// TODO: 这个代码不对, 这个单独的函数只是负责处理一个单独的结构体, 如果想要处理结构列表, 应该还要再拆出来一个函数。
	query, qerr := tree_sitter.NewQuery(gocodeScalpel.Language, queryString)
	if qerr != nil {
		log.Fatalf("创建query失败: %v", qerr)
		return nil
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
	ans := make([]*StructDeclarationInfo_v2, 0) // 这个到底是不是0, 需要讲究一下。
	// 下面这个逻辑只是为了调试输出, 其实没啥用。
	for qm != nil {
		struct_info, err := structmatch2info_v2(captureNames, qm, gocodeScalpel.SourceCode)
		if err != nil {
			log.Fatalf("出问题了, %v", err)
			return nil
		}
		ans = append(ans, struct_info)
		// pattern_index, capturesInqm := qm.PatternIndex, qm.Captures
		// fmt.Println("pattern_index: ", pattern_index)
		// // 首先要明确, captureName是我们在query中用@符号标注起来的部分。
		// // 下面这个i是当前match中的capture的索引, 每一个capture表示一个captureName的结果,一个captureName有多个captre与之对应。
		// capturesInqm := qm.Captures
		// for i, capture := range capturesInqm {
		// 	// 这个index,就表示当前这个capture是对应于哪个captureName, 一个capture对应一个节点。
		// 	// 那么这个逻辑就理的很清晰了。
		// 	index, node := capture.Index, capture.Node // 一个capture就这俩属性。
		// 	capName := "unknown"
		// 	if int(index) < len(captureNames) {
		// 		capName = captureNames[index] // 也就是说capture.Index是和query里面的是对应的。
		// 	}
		// 	// 下面就是字段映射环节。
		// 	// 由于它这个匹配的逻辑的问题, captureNames中有的字段, 在实际的Captures中不一定存在。
		// 	fmt.Printf(
		// 		"  Capture %d (Name: @%s, Index: %d, Kind: %s): %s\n",
		// 		i,                                       // 捕获在当前 Match 列表中的序号
		// 		capName,                                 // 捕获的名称 (来自查询)
		// 		capture.Index,                           // 捕获在查询定义中的全局索引
		// 		node.Kind(),                             // 节点类型
		// 		node.Utf8Text(gocodeScalpel.SourceCode), // 节点内容
		// 	)
		// }
		qm = qms.Next() // 这个Next我没有测试过, 但是我估计是类似一个迭代器一样，只能走一遍。
	}

	// v2是重构过的, 说是重构，其实也就是把函数拆分了一下而已。

	return ans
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

// 一次只处理一个结构体。一个qm也只能代表一个结构体。
// 虽然可能会存在一个query上的bug，就是同一个结构体解析出来了多个差异很小的多个qm。
// 这个原始代码是我自己写的, 但是我觉得肯定是有问题的, 我让ai优化一下。
func structmatch2info_v1(queryNames []string, qm *tree_sitter.QueryMatch, sourceCode []byte) (*StructDeclarationInfo_v2, error) {
	// 这个name就是querystring中把@符号去掉之后的全部文本, 包含那个点符号
	capturesInqm := qm.Captures // 一个Captures对应一套queryNames
	// TODO: queryMatch类型里面有一个NodesForCaptureIndex()的方法, 记得用一下。这个方法就是返回每个@xxx的模式匹配了多少个节点。
	// var name2index map[string]int // 只是声明了, 但是没有初始化，是我目前比较常翻的一个问题。
	name2queryindex := make(map[string]int)
	for i, capName := range queryNames {
		name2queryindex[capName] = i
	}
	// TODO: 有空研究一下go语言中的append的各种操作逻辑。
	name2captureindexes := make(map[string][]int) // nil的一维切片也可以安全的使用append。
	// 这个里面的有序性是很重要的, 一定是要有序的。
	for i, capture := range capturesInqm {
		name := queryNames[capture.Index]
		name2captureindexes[name] = append(name2captureindexes[name], i)
	}

	// 先创建一个空的结构体信息
	// TODO: 这个v2的管理方式是真的乱，后面不允许这个搞了。
	structInfo := &StructDeclarationInfo_v2{
		FieldDeclarationInfoList: []FieldDeclarationInfo_v2{},
		MethodInfoList:           []string{}, // String那种简单类型声明即使初始化。
	}

	// 首先提取结构体的名称，这个是唯一的
	structTypeIdentNodes := qm.NodesForCaptureIndex(uint(name2queryindex["struct.type_identifier"]))
	if len(structTypeIdentNodes) != 1 {
		log.Fatalf("结构体名称不唯一, 存在问题: %v", structTypeIdentNodes)
	}
	structInfo.TypeIdentifier = structTypeIdentNodes[0].Utf8Text(sourceCode)

	// 提取所有的field.declaration, 这个也是比较那啥的。
	fieldDeclarations := qm.NodesForCaptureIndex(uint(name2queryindex["field.declaration"]))
	decIndex := name2captureindexes["field.declaration"]
	if len(decIndex) != len(fieldDeclarations) {
		log.Fatalf("计算有误, fieldDeclarations的个数是: %d, 而decIndex的个数却是%d\n",
			len(fieldDeclarations),
			len(decIndex),
		)
	}

	for i, fieldDec := range fieldDeclarations {
		idxs := decIndex[i]               // 当前要处理的Declaration的索引
		idxe := decIndex[len(decIndex)-1] // 最后一个要处理的Declaration的索引
		if i+1 < len(decIndex) {
			idxe = decIndex[i+1]
		}

		// NOTE: 这个设计成数组, 主要是为了解决 a, b int 这种声明情况, 统一用数组来进行处理。
		var field_type_package string
		var field_type string
		var field_identifiers []string
		for j := idxs + 1; j < idxe; j++ {
			// 在这个范围内, 只可能存在一个类型
			capture := capturesInqm[j]
			qn := queryNames[capture.Index]
			switch qn {
			case "field.identifier":
				{
					field_identifiers = append(field_identifiers, capture.Node.Utf8Text(sourceCode))
				}
			case "field.type_name":
				{
					field_type = capture.Node.Utf8Text(sourceCode)
				}
			case "field.type_package_name":
				{
					field_type_package = capture.Node.Utf8Text(sourceCode)
				}
			}
		}
		// field_info_list := []FieldDeclarationInfo{}
		field_info := FieldDeclarationInfo_v2{
			Text:              fieldDec.Utf8Text(sourceCode),
			PackageIdentifier: field_type_package,
			TypeIdentifier:    field_type,
		}
		if len(field_identifiers) <= 1 { // 嵌入式字段或者普通的字段声明
			// 创建一个字段类型就可以了。
			fi := field_info
			if len(field_identifiers) == 1 {
				field_info.FieldIdentifier = field_identifiers[0]
			}
			structInfo.FieldDeclarationInfoList = append(structInfo.FieldDeclarationInfoList, fi) // 这是最普遍的情况
		} else {
			for k := 0; k < len(field_identifiers); k++ {
				fi := field_info
				fi.FieldIdentifier = field_identifiers[i]
				structInfo.FieldDeclarationInfoList = append(structInfo.FieldDeclarationInfoList, fi)
			}
		}

	}
	return structInfo, nil
}

func structmatch2info_v2(queryNames []string, qm *tree_sitter.QueryMatch, sourceCode []byte) (*StructDeclarationInfo_v2, error) {
	name2queryindex := make(map[string]int, len(queryNames)) // TODO: 这边我记得小白说过有性能优化。
	// 创建名称到查询索引的映射
	for i, capName := range queryNames {
		name2queryindex[capName] = i
	}

	// 创建名称到捕获索引的映射
	capturesInqm := qm.Captures
	name2captureindexes := make(map[string][]int, len(capturesInqm)) // 不写第二个参数是不合法的?
	for i, capture := range capturesInqm {
		name := queryNames[capture.Index]
		name2captureindexes[name] = append(name2captureindexes[name], i)
	}

	// 创建空的结构体信息
	structInfo := &StructDeclarationInfo_v2{
		FieldDeclarationInfoList: make([]FieldDeclarationInfo_v2, 0),
		MethodInfoList:           make([]string, 0),
	}

	// 提取结构体名称
	structTypeIdentifier := CaptureStructTypeIdentifier
	structTypeIdentNodes := qm.NodesForCaptureIndex(uint(name2queryindex[structTypeIdentifier]))
	if len(structTypeIdentNodes) != 1 {
		return nil, fmt.Errorf("结构体名称异常: 期望1个，实际发现%d个", len(structTypeIdentNodes))
	}
	structInfo.TypeIdentifier = structTypeIdentNodes[0].Utf8Text(sourceCode)

	// 提取所有的字段声明
	// TODO: 这边也是要修改的。所以, 我觉得这个函数也是直接复制吧，没有必要共享代码。
	fieldDeclaration := CaptureFieldDeclaration
	fieldDeclarations := qm.NodesForCaptureIndex(uint(name2queryindex[fieldDeclaration]))
	decIndex := name2captureindexes[fieldDeclaration]

	if len(decIndex) != len(fieldDeclarations) {
		return nil, fmt.Errorf("字段数量不匹配: 声明节点%d个，索引%d个",
			len(fieldDeclarations),
			len(decIndex),
		)
	}
	// 详细处理每一个字段声明
	if err := processStructFieldDeclarations(&structInfo.FieldDeclarationInfoList, capturesInqm, queryNames, decIndex, fieldDeclarations, sourceCode); err != nil {
		return nil, err
	}

	return structInfo, nil
}

// processFieldDeclarations 处理所有字段声明
func processStructFieldDeclarations(FieldDeclarationInfoList *[]FieldDeclarationInfo_v2,
	capturesInqm []tree_sitter.QueryCapture,
	queryNames []string,
	decIndex []int,
	fieldDeclarations []tree_sitter.Node,
	sourceCode []byte) error {

	for i, fieldDec := range fieldDeclarations {
		// 确定当前字段声明的索引范围
		idxStart := decIndex[i]
		// idxEnd := decIndex[len(decIndex)-1] // 这个默认值设置的有问题
		idxEnd := len(capturesInqm) // 反正是遍历类型, 所以拿这个兜底不会有大问题, 这个没有-1是因为idx的遍历逻辑。
		if i+1 < len(decIndex) {
			idxEnd = decIndex[i+1]
		}

		// 解析字段信息
		fieldInfo, identifiers, err := parseStructFieldInfo(capturesInqm, queryNames, idxStart, idxEnd, sourceCode)
		if err != nil {
			return err
		}

		fieldInfo.Text = fieldDec.Utf8Text(sourceCode)

		// 根据标识符数量处理字段
		if len(identifiers) <= 1 {
			// 嵌入式字段或单个字段声明
			if len(identifiers) == 1 {
				fieldInfo.FieldIdentifier = identifiers[0]
			}
			*FieldDeclarationInfoList = append(*FieldDeclarationInfoList, fieldInfo)
		} else {
			// 多字段声明 (a, b int 这种情况)
			for _, identifier := range identifiers {
				fieldCopy := fieldInfo
				fieldCopy.FieldIdentifier = identifier
				*FieldDeclarationInfoList = append(*FieldDeclarationInfoList, fieldCopy)
			}
		}
	}

	return nil
}

// parseFieldInfo 从捕获中解析字段类型信息

func parseStructFieldInfo(
	capturesInqm []tree_sitter.QueryCapture,
	queryNames []string,
	idxStart int,
	idxEnd int,
	sourceCode []byte) (FieldDeclarationInfo_v2, []string, error) {

	var fieldTypePackage string
	var fieldType string
	var fieldIdentifiers []string

	for j := idxStart + 1; j < idxEnd; j++ {
		capture := capturesInqm[j]
		queryName := queryNames[capture.Index]

		// TODO: 下面的case中还需要针对method和function来做具体的处理。
		// 所以, 这个函数也是建议重新写吧, 不要共享代码了。
		// 但是, 其实也可以增加一点复杂的逻辑来增强它处理的范围, 我觉得也是可以的。
		// 没必要, 还是重写吧。TODO: 就这么决定了。
		switch queryName {
		case CaptureFieldIdentifier:
			fieldIdentifiers = append(fieldIdentifiers, capture.Node.Utf8Text(sourceCode))
		case CaptureFieldTypeName:
			fieldType = capture.Node.Utf8Text(sourceCode)
		case CaptureFieldTypePackageName:
			fieldTypePackage = capture.Node.Utf8Text(sourceCode)
		}
	}

	return FieldDeclarationInfo_v2{
		PackageIdentifier: fieldTypePackage,
		TypeIdentifier:    fieldType,
	}, fieldIdentifiers, nil
}
