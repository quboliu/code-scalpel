package goscalpel

import tree_sitter "github.com/tree-sitter/go-tree-sitter"

// Declaration
type FieldDeclarationInfo struct {
	Text              string `json:"text"`
	FieldIdentifier   string `json:"field_identifier"`
	PackageIdentifier string `json:"package_identifier"`
	TypeIdentifier    string `json:"type_identifier"`
}

// 处理单个字段声明，返回所有字段信息
// 这个是用来处理一个"field_declaration"节点的。
func ExtractFieldDeclarationInfo(
	analyzer *GoCodeScalpel,
	fieldDecl *tree_sitter.Node,
) []FieldDeclarationInfo {
	// 这段代码就可以优化一下，变成FindDescendantsByKind
	var results []FieldDeclarationInfo

	// 抽象了一下实现, 把它提取到如下的实现。
	fieldIdentifiers := FindDescendantsByKind(fieldDecl, "field_identifier")

	// var fieldIdentifiers []*tree_sitter.Node
	// for j := 0; j < int(fieldDecl.ChildCount()); j++ {
	// 	node := fieldDecl.Child(uint(j))
	// 	if node != nil && node.Kind() == "field_identifier" {
	// 		fieldIdentifiers = append(fieldIdentifiers, node)
	// 	}
	// }

	// 查找类型信息
	var typeIdent, packageIdent string

	// 查找类型标识符
	typeIdentNode := FindFirstDescendantByKind(fieldDecl, "type_identifier")
	if typeIdentNode != nil {
		typeIdent = analyzer.GetNodeText(typeIdentNode)
	}

	// 查找包标识符
	packageIdentNode := FindFirstDescendantByKind(
		fieldDecl,
		"package_identifier",
	)
	if packageIdentNode != nil {
		packageIdent = analyzer.GetNodeText(packageIdentNode)
	}

	// 为每个字段标识符创建一个 FieldDeclarationInfo
	for _, fieldIdentNode := range fieldIdentifiers {
		results = append(results, FieldDeclarationInfo{
			Text:              analyzer.GetNodeText(fieldDecl),
			FieldIdentifier:   analyzer.GetNodeText(fieldIdentNode),
			PackageIdentifier: packageIdent,
			TypeIdentifier:    typeIdent,
		})
	}

	return results
}
