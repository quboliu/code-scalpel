package goscalpel

import (
	"fmt"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// 这边是单独处理每个parameter_declaration的, 不是用来处理parameter_list的, 这一点一定要注意。
// ParameterDeclarationInfo 表示参数声明信息
type ParameterDeclarationInfo struct {
	Text           string `json:"text"` // Text和Identifier这些节点提取物有本质的区别。
	Identifier     string `json:"identifier"`
	TypeIdentifier string `json:"type_identifier"`
}

// 注意，这里是Extract，是提取，不是Get。我老是搞混Extract和Get的区别。
// 这个函数现在支持多种参数声明格式，包括：
// - 标准格式：name string
// - 多标识符共享类型：name, address string
// - 指针类型：p *Person
// - 切片类型：friends []Person
// - 映射类型：data map[string]int
// - 通道类型：ch chan int
// - 函数类型：callback func(string) bool
// - 接口类型：data interface{}
// - 可变参数：args ...string
func ExtractParameterDeclarationInfo(
	analyzer *GoCodeScalpel,
	parameterDecl *tree_sitter.Node,
) *ParameterDeclarationInfo {
	// 获取参数声明的完整文本
	text := analyzer.GetNodeText(parameterDecl)

	// 查找所有标识符和类型标识符
	identNodes := FindDescendantsByKind(parameterDecl, "identifier")
	typeIdentNodes := FindDescendantsByKind(parameterDecl, "type_identifier")

	// 初始化变量
	var identifier string
	var typeIdentifier string

	// 处理标识符
	if len(identNodes) > 0 {
		identifier = analyzer.GetNodeText(identNodes[0])
	}

	// 处理基本类型标识符
	if len(typeIdentNodes) == 1 {
		typeIdentifier = analyzer.GetNodeText(typeIdentNodes[0])
		return &ParameterDeclarationInfo{
			Text:           text,
			Identifier:     identifier,
			TypeIdentifier: typeIdentifier,
		}
	} else if len(typeIdentNodes) > 1 {
		// 处理多个类型标识符的情况（如泛型、映射等）
		// 这里简单地使用第一个类型标识符
		typeIdentifier = analyzer.GetNodeText(typeIdentNodes[0])
	}

	// 处理特殊类型

	// 1. 指针类型
	pointerTypes := FindDescendantsByKind(parameterDecl, "pointer_type")
	if len(pointerTypes) > 0 {
		pointerTypeIdents := FindDescendantsByKind(pointerTypes[0], "type_identifier")
		if len(pointerTypeIdents) > 0 {
			typeIdentifier = analyzer.GetNodeText(pointerTypeIdents[0])
			return &ParameterDeclarationInfo{
				Text:           text,
				Identifier:     identifier,
				TypeIdentifier: typeIdentifier,
			}
		}
	}

	// 2. 切片类型
	sliceTypes := FindDescendantsByKind(parameterDecl, "slice_type")
	if len(sliceTypes) > 0 {
		sliceTypeIdents := FindDescendantsByKind(sliceTypes[0], "type_identifier")
		if len(sliceTypeIdents) > 0 {
			typeIdentifier = analyzer.GetNodeText(sliceTypeIdents[0])
			return &ParameterDeclarationInfo{
				Text:           text,
				Identifier:     identifier,
				TypeIdentifier: typeIdentifier,
			}
		}
	}

	// 3. 映射类型
	mapTypes := FindDescendantsByKind(parameterDecl, "map_type")
	if len(mapTypes) > 0 {
		// 对于映射类型，我们只关心值类型
		mapValueTypes := FindDescendantsByKind(mapTypes[0], "type_identifier")
		if len(mapValueTypes) > 0 {
			// 通常最后一个类型标识符是值类型
			typeIdentifier = analyzer.GetNodeText(mapValueTypes[len(mapValueTypes)-1])
			return &ParameterDeclarationInfo{
				Text:           text,
				Identifier:     identifier,
				TypeIdentifier: typeIdentifier,
			}
		}
	}

	// 4. 通道类型
	chanTypes := FindDescendantsByKind(parameterDecl, "channel_type")
	if len(chanTypes) > 0 {
		// 处理通道类型
		// 首先检查是否有类型标识符
		chanTypeIdents := FindDescendantsByKind(chanTypes[0], "type_identifier")
		if len(chanTypeIdents) > 0 {
			typeIdentifier = analyzer.GetNodeText(chanTypeIdents[0])
		} else {
			// 检查是否是 chan struct{} 类型
			structTypes := FindDescendantsByKind(chanTypes[0], "struct_type")
			if len(structTypes) > 0 {
				typeIdentifier = "struct{}"
			} else {
				// 其他通道类型，尝试获取完整的通道类型文本
				chanTypeText := analyzer.GetNodeText(chanTypes[0])
				// 移除 "chan " 前缀
				if len(chanTypeText) > 5 {
					typeIdentifier = chanTypeText[5:]
				} else {
					typeIdentifier = "chan"
				}
			}
		}
		return &ParameterDeclarationInfo{
			Text:           text,
			Identifier:     identifier,
			TypeIdentifier: typeIdentifier,
		}
	}

	// 5. 函数类型
	funcTypes := FindDescendantsByKind(parameterDecl, "function_type")
	if len(funcTypes) > 0 {
		// 对于函数类型，我们使用"func"作为类型标识符
		typeIdentifier = "func"
		return &ParameterDeclarationInfo{
			Text:           text,
			Identifier:     identifier,
			TypeIdentifier: typeIdentifier,
		}
	}

	// 6. 接口类型
	interfaceTypes := FindDescendantsByKind(parameterDecl, "interface_type")
	if len(interfaceTypes) > 0 {
		typeIdentifier = "interface{}"
		return &ParameterDeclarationInfo{
			Text:           text,
			Identifier:     identifier,
			TypeIdentifier: typeIdentifier,
		}
	}

	// 7. 可变参数
	if strings.Contains(text, "...") {
		// 提取可变参数的类型
		parts := strings.Split(text, "...")
		if len(parts) > 1 {
			typeIdentifier = strings.TrimSpace(parts[1])
			return &ParameterDeclarationInfo{
				Text:           text,
				Identifier:     identifier,
				TypeIdentifier: typeIdentifier,
			}
		}
	}

	// 如果没有找到类型标识符，但有标识符，可能是省略了类型的参数
	if identifier != "" && typeIdentifier == "" {
		// 尝试从文本中提取类型
		parts := strings.Split(text, identifier)
		if len(parts) > 1 {
			typeIdentifier = strings.TrimSpace(parts[1])
		}
	}

	// 如果仍然没有找到类型标识符，使用一个默认值
	if typeIdentifier == "" {
		typeIdentifier = "unknown"
		fmt.Printf("警告: 无法确定参数 '%s' 的类型\n", text)
	}

	return &ParameterDeclarationInfo{
		Text:           text,
		Identifier:     identifier,
		TypeIdentifier: typeIdentifier,
	}
}
