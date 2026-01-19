package goscalpel

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

type MethodDeclarationInfo_v2 struct {
	Signature     string                    `json:"signature" csv:"signature" yaml:"signature"`                // 方法的完整签名
	Identifier    string                    `json:"identifier" csv:"identifier" yaml:"identifier"`             // 方法名
	Explication   string                    `json:"explication" csv:"explication" yaml:"explication"`          // 方法的功能说明
	ParameterList []FieldDeclarationInfo_v2 `json:"parameter_list" csv:"parameter_list" yaml:"parameter_list"` // 参数列表
	ResultList    []FieldDeclarationInfo_v2 `json:"return_list" csv:"return_list" yaml:"return_list"`          // 返回值列表
	Receiver      FieldDeclarationInfo_v2   `json:"receiver_type" csv:"receiver_type" yaml:"receiver_type"`    // 方法的接受者的标识符和类型。
}

func ExtractMethodDeclarationInfo_v2(
	queryString string,
	gocodeScalpel *GoCodeScalpel,
) ([]*MethodDeclarationInfo_v2, error) {
	query, qerr := tree_sitter.NewQuery(gocodeScalpel.Language, queryString)
	if qerr != nil {
		log.Fatalf("创建query失败: %v", qerr)
		return nil, qerr
	}
	defer query.Close()
	captureNames := query.CaptureNames()

	qc := tree_sitter.NewQueryCursor()
	defer qc.Close()

	qms := qc.Matches(query, gocodeScalpel.RootNode, gocodeScalpel.SourceCode)
	qm := qms.Next()
	if qm == nil {
		log.Println("没有找到匹配的节点")
		return nil, errors.New("something went wrong")
	}
	ans := make([]*MethodDeclarationInfo_v2, 0)
	for qm != nil {
		method_info, err := methodmatch2info_v1(captureNames, qm, gocodeScalpel.SourceCode)
		if err != nil {
			log.Fatalf("出问题了, %v", err)
			return nil, errors.New("something went wrong")
		}
		ans = append(ans, method_info)
		qm = qms.Next()
	}
	fmt.Printf("总共提取了%d个方法。\n", len(ans))
	return ans, nil
}

// 这个是把完整的方法提取内容进行分组。
func GroupMethodsByReceiver_v2(methods []*MethodDeclarationInfo_v2) map[string][]MethodDeclarationInfo_v2 {
	result := make(map[string][]MethodDeclarationInfo_v2)
	fmt.Printf("开始对所有的方法进行分组, 总共有%d个方法\n", len(methods))
	for _, method := range methods {
		if method == nil {
			continue
		}
		struct_type := ""
		receiver := method.Receiver
		if receiver.TypeIdentifier == "" {
			// 如果接收器类型为空，归类到"unknown"
			struct_type = "unknown"
		}
		// if []rune()[0] == []rune("*")[0] { // 太丑了这个
		if strings.HasPrefix(receiver.TypeIdentifier, "*") {
			struct_type = string(receiver.TypeIdentifier[1:]) // 这个大多数是没有问题的, 但是还是有健壮性问题
			// runes := []rune(receiver.TypeIdentifier)
			// struct_type = string(runes[1:])
		}

		// 将方法添加到对应接收器类型的列表中
		result[struct_type] = append(result[struct_type], *method)
	}
	fmt.Println("已经装配完成, 每个结构的方法个数如下: ")
	for key, value := range result {
		fmt.Printf("类型: %s, 方法个数: %d\n", key, len(value))
	}
	return result
}

// 这个只组织方法签名的提取。
func GroupMethodsByReceiver_v3(methods []*MethodDeclarationInfo_v2) map[string][]string {
	result := make(map[string][]string)
	fmt.Printf("开始对所有的方法进行分组, 总共有%d个方法\n", len(methods))
	for _, method := range methods {
		if method == nil {
			continue
		}
		struct_type := ""
		receiver := method.Receiver
		if receiver.TypeIdentifier == "" {
			// 如果接收器类型为空，归类到"unknown"
			struct_type = "unknown"
		}
		// if []rune()[0] == []rune("*")[0] { // 太丑了这个
		if strings.HasPrefix(receiver.TypeIdentifier, "*") {
			struct_type = string(receiver.TypeIdentifier[1:]) // 这个大多数是没有问题的, 但是还是有健壮性问题
			// runes := []rune(receiver.TypeIdentifier)
			// struct_type = string(runes[1:])
		}

		// 将方法添加到对应接收器类型的列表中
		result[struct_type] = append(result[struct_type], (*method).Signature)
	}
	fmt.Println("已经装配完成, 每个结构的方法个数如下: ")
	for key, value := range result {
		fmt.Printf("类型: %s, 方法个数: %d\n", key, len(value))
	}
	return result
}

func methodmatch2info_v1(queryNames []string, qm *tree_sitter.QueryMatch, sourceCode []byte) (*MethodDeclarationInfo_v2, error) {
	name2queryindex := make(map[string]int, len(queryNames)) // TODO: 这边我记得小白说过有性能优化。
	// 创建名称到查询索引的映射
	for i, capName := range queryNames {
		name2queryindex[capName] = i
	}

	// 创建名称到捕获索引的映射
	// TODO: 这个流程可以优化, 对于某一类的处理, 这两个name2都是全局的。
	// 错误的, 这个不是全局，每个match的结果都要重新计算，差点搞错了。
	capturesInqm := qm.Captures
	name2captureindexes := make(map[string][]int, len(capturesInqm)) // 不写第二个参数是不合法的?
	for i, capture := range capturesInqm {
		name := queryNames[capture.Index]
		name2captureindexes[name] = append(name2captureindexes[name], i)
	}

	// 创建空的结构体信息
	methodInfo := &MethodDeclarationInfo_v2{
		ParameterList: make([]FieldDeclarationInfo_v2, 0),
		ResultList:    make([]FieldDeclarationInfo_v2, 0),
	}

	// 提取方法名称
	methodCaptureName := CaptureMethodName
	methodNameNodes := qm.NodesForCaptureIndex(uint(name2queryindex[methodCaptureName]))
	if len(methodNameNodes) != 1 {
		return nil, fmt.Errorf("结构体名称异常, 期望1个, 实际发现%d个", len(methodNameNodes))
	}
	methodInfo.Identifier = methodNameNodes[0].Utf8Text(sourceCode)
	// fmt.Println("当前正在处理的方法是: ", methodInfo.Identifier)

	// 提取方法签名
	// fmt.Println("正在提取方法签名")
	methodall := CaptureMethodAll
	methodbody := CaptureMethodBody
	methodallNodes := qm.NodesForCaptureIndex(uint(name2queryindex[methodall]))
	methodbodyNodes := qm.NodesForCaptureIndex(uint(name2queryindex[methodbody]))
	if len(methodallNodes) != 1 {
		return nil, fmt.Errorf("method.all未匹配到1个节点, 实际匹配到%d个", len(methodallNodes))
	}
	if len(methodbodyNodes) != 1 {
		return nil, fmt.Errorf("method.body未匹配到1个节点, 实际匹配到%d个", len(methodbodyNodes))
	}
	vgetsignature := func(A, B []byte) []byte {
		if len(B) > len(A) || !bytes.HasSuffix(A, B) {
			// B 不是 A 的后缀，返回 A 的拷贝
			return append([]byte(nil), A...)
		}
		return A[:len(A)-len(B)]
	}
	sig := string(vgetsignature([]byte(methodallNodes[0].Utf8Text(sourceCode)), []byte(methodbodyNodes[0].Utf8Text(sourceCode))))
	methodInfo.Signature = sig

	// 提取Receiver, 肯定是有Receiver, 且有且仅有一个Receiver。
	receivername := CaptureReceiverName
	receivertype := CaptureReceiverType
	receiverNameNodes := qm.NodesForCaptureIndex(uint(name2queryindex[receivername]))
	receiverTypeNodes := qm.NodesForCaptureIndex(uint(name2queryindex[receivertype]))
	var reciever FieldDeclarationInfo_v2
	if len(receiverNameNodes) != 1 {
		fmt.Printf("receiver未写接收者变量名, len(receiverNameNodes) = %d\n",
			len(receiverNameNodes))
		// 未写变量名不是致命错误。
		// log.Fatalf("receiver未写接收者变量名, len(receiverNameNodes) = %d",
		// 	len(receiverNameNodes))
		reciever = FieldDeclarationInfo_v2{ // 有空也可以补充一个receiver_declaration的内容作为结构体的Text内容。
			// FieldIdentifier: receiverNameNodes[0].Utf8Text(sourceCode),
			TypeIdentifier: receiverTypeNodes[0].Utf8Text(sourceCode),
		}
	} else if len(receiverTypeNodes) != 1 { // 括号对齐的这么严格的吗。
		fmt.Printf("receiver未写接收者类型名, len(receiverTypeNodes) = %d\n",
			len(receiverTypeNodes))
		log.Fatalf("receiver未写接收者类型名, len(receiverNameNodes) = %d\n",
			len(receiverTypeNodes))
		reciever = FieldDeclarationInfo_v2{ // 有空也可以补充一个receiver_declaration的内容作为结构体的Text内容。
			FieldIdentifier: receiverNameNodes[0].Utf8Text(sourceCode),
			// TypeIdentifier:  receiverTypeNodes[0].Utf8Text(sourceCode),
		}
	} else {
		reciever = FieldDeclarationInfo_v2{ // 有空也可以补充一个receiver_declaration的内容作为结构体的Text内容。
			FieldIdentifier: receiverNameNodes[0].Utf8Text(sourceCode),
			TypeIdentifier:  receiverTypeNodes[0].Utf8Text(sourceCode),
		}
	}
	methodInfo.Receiver = reciever

	// 提取方法参数列表, 也统一类似结构体一样处理吧。
	param_decl := CaptureParamDecl
	paramDeclNodes := qm.NodesForCaptureIndex(uint(name2queryindex[param_decl]))
	decIndex := name2captureindexes[param_decl]

	if len(decIndex) != len(paramDeclNodes) {
		return nil, fmt.Errorf("字段数量不匹配, 索引%d个, 节点有%d个", len(decIndex), len(paramDeclNodes))
	}

	// 这边有一个判0的逻辑应该
	if len(decIndex) == 0 {
		log.Println("该方法没有参数列表")
	} else {
		if err := processMethodFieldDeclarations(
			&methodInfo.ParameterList,
			capturesInqm,
			queryNames,
			decIndex,
			paramDeclNodes,
			sourceCode,
		); err != nil {
			log.Println("参数列表解析出错, 将保持参数列表为空。")
			// return nil, errors.New("参数列表解析出错。")
		}
	}

	result_decl := CaptureResultDecl
	resultDeclNodes := qm.NodesForCaptureIndex(uint(name2queryindex[result_decl]))
	decIndex = name2captureindexes[result_decl] // 变量复用

	if len(decIndex) != len(resultDeclNodes) {
		return nil, fmt.Errorf("result字段数量不匹配, 索引%d个, 节点有%d个", len(decIndex), len(paramDeclNodes))
	}
	if len(decIndex) == 0 {
		log.Println("该方法没有返回值列表")
	} else {
		if err := processMethodFieldDeclarations(
			&methodInfo.ResultList,
			capturesInqm,
			queryNames,
			decIndex,
			resultDeclNodes,
			sourceCode,
		); err != nil {
			log.Println("返回值列表解析出错, 将保持返回值列表为空。")
			// return nil, err
		}
	}
	return methodInfo, nil
}

// processFieldDeclarations 处理所有字段声明
func processMethodFieldDeclarations(FieldDeclarationInfoList *[]FieldDeclarationInfo_v2,
	capturesInqm []tree_sitter.QueryCapture,
	queryNames []string,
	decIndex []int,
	fieldDeclarations []tree_sitter.Node,
	sourceCode []byte) error {

	for i, fieldDec := range fieldDeclarations {
		// 确定当前字段声明的索引范围
		idxStart := decIndex[i]
		// idxEnd := decIndex[len(decIndex)-1] // 这个默认值设置的有问题
		// 这边的这个逻辑可以处理单类型的返回值。
		idxEnd := len(capturesInqm) // 反正是遍历类型, 所以拿这个兜底不会有大问题, 这个没有-1是因为idx的遍历逻辑。
		if i+1 < len(decIndex) {
			idxEnd = decIndex[i+1]
		}

		// 解析字段信息
		fieldInfo, identifiers, err := parseMethodFieldInfo(capturesInqm, queryNames, idxStart, idxEnd, sourceCode)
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

func parseMethodFieldInfo(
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

		switch queryName {
		case CaptureFieldIdentifier:
			fieldIdentifiers = append(fieldIdentifiers, capture.Node.Utf8Text(sourceCode))
		case CaptureFieldTypeName:
			fieldType = capture.Node.Utf8Text(sourceCode)
		case CaptureFieldTypePackageName:
			fieldTypePackage = capture.Node.Utf8Text(sourceCode)
		// 上面三个是结构体解析的遗产, 后面可以精简一下, 这个方法共享出去?
		// 下面两个是处理方法参数的, 在方法参数的处理中, 我们没有去处理包名。
		case CaptureParamName:
			fieldIdentifiers = append(fieldIdentifiers, capture.Node.Utf8Text(sourceCode))
		case CaptureParamType:
			fieldType = capture.Node.Utf8Text(sourceCode)
			// 下面两个是处理返回值类型的。
		case CaptureResultName:
			fieldIdentifiers = append(fieldIdentifiers, capture.Node.Utf8Text(sourceCode))
		case CaptureResultType:
			fieldType = capture.Node.Utf8Text(sourceCode)
		}
	}

	return FieldDeclarationInfo_v2{
		PackageIdentifier: fieldTypePackage,
		TypeIdentifier:    fieldType,
	}, fieldIdentifiers, nil
}
