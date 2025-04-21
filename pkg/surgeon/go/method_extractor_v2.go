package goscalpel

import (
	"errors"
	"fmt"
	"log"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

type MethodDeclarationInfo_v2 struct {
	Signature     string                 `json:"signature" csv:"signature" yaml:"signature"`                // 函数的完整签名
	Identifier    string                 `json:"identifier" csv:"identifier" yaml:"identifier"`             // 函数名
	ParameterList []FieldDeclarationInfo `json:"parameter_list" csv:"parameter_list" yaml:"parameter_list"` // 参数列表
	ReturnList    []FieldDeclarationInfo `json:"return_list" csv:"return_list" yaml:"return_list"`          // 返回值列表
	Receiver      FieldDeclarationInfo   `json:"receiver_type" csv:"receiver_type" yaml:"receiver_type"`    // 方法的接受者的标识符和类型。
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
		method_info, err := match2info_v2()
	}
}

func GroupMethodsByReceiver_v2(methods []*MethodDeclarationInfo) map[string][]MethodDeclarationInfo {
	result := make(map[string][]MethodDeclarationInfo)

	for _, method := range methods {
		if method == nil {
			continue
		}

		receiverType := method.ReceiverTypeIdentifier
		if receiverType == "" {
			// 如果接收器类型为空，归类到"unknown"
			receiverType = "unknown"
		}

		// 将方法添加到对应接收器类型的列表中
		result[receiverType] = append(result[receiverType], *method)
	}

	return result
}

func methodmatch2info_v1(queryNames []string, qm *tree_sitter.QueryMatch, sourceCode []byte) (*MethodDeclarationInfo, error) {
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
	methodInfo := &MethodDeclarationInfo_v2{
		ParameterList: make([]FieldDeclarationInfo, 0),
		ReturnList:    make([]FieldDeclarationInfo, 0),
	}

	// 提取函数名称
	methodCaptureName := "method.name"
	methodNameNodes := qm.NodesForCaptureIndex(uint(name2queryindex[methodCaptureName]))
	if len(methodNameNodes) != 1 {
		return nil, fmt.Errorf("结构体名称异常, 期望1个, 实际发现%d个", len(methodNameNodes))
	}
	methodInfo.Identifier = methodNameNodes[0].Utf8Text(sourceCode)

	// 提取Receiver, 肯定是有的，且仅有一个。
	receivername := "receiver.name"
	receivertype := "receiver.type"
	receiverNameNodes := qm.NodesForCaptureIndex(uint(name2queryindex[receivername]))
	receiverTypeNodes := qm.NodesForCaptureIndex(uint(name2queryindex[receivertype]))

	reciever := FieldDeclarationInfo{
		FieldIdentifier: receiverNameNodes[0].Utf8Text(sourceCode),
		TypeIdentifier:  receiverTypeNodes[0].Utf8Text(sourceCode),
	}
	methodInfo.Receiver = reciever

	// 提取参数列表
	
	// 提取返回值列表
}
