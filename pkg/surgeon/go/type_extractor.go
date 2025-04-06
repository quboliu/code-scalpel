package goscalpel

import tree_sitter "github.com/tree-sitter/go-tree-sitter"

// 一个type 主要有三种基本结构组成, 标识符, Field字段名, 方法
type TypeDeclarationInfo struct {
	TypeIdentifier           string                  `json:"type_identifier"`
	FieldDeclarationInfoList []FieldDeclarationInfo  `json:"field_info_list"`
	MethodInfoList           []MethodDeclarationInfo `json:"method_info_list"`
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
	}
}
