package goscalpel

import (
	"fmt"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// ParameterDeclarationInfo 表示参数声明信息
type ParameterDeclarationInfo struct {
	Text           string `json:"text"` // Text和Identifier这些节点提取物有本质的区别。
	Identifier     string `json:"identifier"`
	TypeIdentifier string `json:"type_identifier"`
}

// 注意，这里是Extract，是提取，不是Get。我老是搞混Extract和Get的区别。
// TODO: 这边没有考虑那种，var a, b int，就类似这种情形，后面可以补充上。
// TODO: 注意这边的返回值，是指针。因为如果不是指针的话就不能返回nil。
// 这边其实是一个很值得注意的点。
func ExtractParameterDeclarationInfo(analyzer *GoCodeScalpel, parameterDecl *tree_sitter.Node) *ParameterDeclarationInfo {
	identNode := FindDescendantsByKind(parameterDecl, "identifier")
	typeIdentNode := FindDescendantsByKind(parameterDecl, "type_identifier")
	if len(identNode) != 1 || len(typeIdentNode) != 1 {
		// 这边还有没有更加高级一点的报错声明。
		fmt.Printf("参数声明格式错误: 标识符数量=%d, 类型标识符数量=%d (期望各为1)\n",
			len(identNode), len(typeIdentNode))
		return nil
	}
	return &ParameterDeclarationInfo{
		Text:           analyzer.GetNodeText(parameterDecl),
		Identifier:     analyzer.GetNodeText(identNode[0]),
		TypeIdentifier: analyzer.GetNodeText(typeIdentNode[0]),
	}
}
