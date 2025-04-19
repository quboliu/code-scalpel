package goscalpel

import (
	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// 一个type 主要有三种基本结构组成, 标识符, Field字段名, 方法
type TypeDeclarationInfo struct {
	TypeIdentifier           string                  `json:"type_identifier"`
	FieldDeclarationInfoList []FieldDeclarationInfo  `json:"field_info_list"`
	MethodInfoList           []MethodDeclarationInfo `json:"method_info_list"`
}

// 提供一个包内函数，用于设置MethodInfoList, 参数就很简单的接受一个[]MethodDeclarationInfo就行。
// SetMethods 设置类型声明的方法列表
func (t *TypeDeclarationInfo) SetMethods(methods []MethodDeclarationInfo) {
	t.MethodInfoList = methods
}

// 这个函数是针对一个typeDeclaration类型的节点，然后把它的内容提取出来, 返回的必然是一个TypeDeclarationInfo
func ExtractTypeDeclarationInfo(
	analyzer *GoCodeScalpel,
	typeDecl *tree_sitter.Node,
) TypeDeclarationInfo {
	var FieldDeclarationInfoList []FieldDeclarationInfo
	// var MethodInfoList []MethodDeclarationInfo
	var TypeIdentifier string

	// 这个第一个type_identifier一定是typeDeclaration的identifier。
	// 而非下面那些FieldDeclaration的identifier。
	typeIdentNode := FindFirstDescendantByKind(typeDecl, "type_identifier")
	if typeIdentNode != nil {
		TypeIdentifier = analyzer.GetNodeText(typeIdentNode)
	}
	// 然后找到所有的FieldDeclarationNode

	FieldDeclNodes := FindDescendantsByKind(typeDecl, "field_declaration")
	for _, fieldDeclNode := range FieldDeclNodes {
		// 注意这边的展开操作符。
		FieldDeclarationInfoList = append(
			FieldDeclarationInfoList,
			ExtractFieldDeclarationInfo(analyzer, fieldDeclNode)...)
	}
	return TypeDeclarationInfo{ // 那个字段如果不写, 那么那个字段就是默认为空。
		TypeIdentifier:           TypeIdentifier,
		FieldDeclarationInfoList: FieldDeclarationInfoList,
		MethodInfoList:           nil, //
	}
}

// 实现一下这个并发编程, 并且可以选择并发，也可以选择不并发。
// 就是method_extractor和type_extractor可以是并发的，然后由于type_extractor需要用到method_extractor的结果来获取MethodInfoList。
// 所以type_extractor需要等待method_extractor的结果。
// 所以type_extractor需要一个channel来传递method_extractor的结果。
// 但是method_extractor和type_extractor又不是完全耦合的，如果没有执行method_extractor的话。
// 那么MethodInfoList可以是空。
