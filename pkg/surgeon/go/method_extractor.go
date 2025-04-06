package goscalpel

import (
	"fmt"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// MethodDeclarationInfo 统一表示函数声明信息, 因为在Tree里面，无论是方法还是函数都用method_declaration来表示。
// TODO: 这边的所有字段名字开头都要大写, 说是因为后面的那个json标签。
type MethodDeclarationInfo struct {
	MethodSignature string                     `json:"method_signature"` // 方法的完整签名
	FieldIdentifier string                     `json:"field_identifier"`
	ParameterList   []ParameterDeclarationInfo `json:"parameter_list"` // 用来存储真正的参数
	ReturnList      []ParameterDeclarationInfo `json:"return_list"`    // 用来存储真正的返回值
}

// 整个这个代码中还没有用到panic, 不知道panic怎么用。
func ExtractMethodDeclarationInfo(analyzer *GoCodeScalpel, methodDecl *tree_sitter.Node) *MethodDeclarationInfo {
	// 函数名本身很简单, 就是一个FieldIdentifier的儿子节点
	// ParameterList: 要么是第二个ParameterList, 要么就不是, 这边也是需要做愚蠢但又必要的判断。算是很“业务”的一段代码。
	// 返回值有三种情况，要么是倒数第一个 ParameterList, 要么是唯一一个儿子节点type_identifier，要么就是没有。
	var result *MethodDeclarationInfo
	AllParameterList := FindDescendantsByKind(methodDecl, "parameter_list")

	// 查找方法标识符节点, 不要学python那样，觉得写一长串觉得很屌, 没用的，错误出理，代码可读性都很差。
	// fieldIdentifiersText := analyzer.GetNodeText(FindFirstDescendantByKind(methodDecl, "field_identifier"))
	fieldIdentNode := FindFirstDescendantByKind(methodDecl, "field_identifier")
	if fieldIdentNode == nil {
		fmt.Printf("警告: 未找到方法标识符\n")
		return nil
	}
	fieldIdentifier := analyzer.GetNodeText(fieldIdentNode)
	lengthofparalist := len(AllParameterList)

	// 获取方法声明的完整文本
	methodText := analyzer.GetNodeText(methodDecl)

	// 查找第一个 { 的位置
	braceIndex := strings.Index(methodText, "{")
	if braceIndex == -1 {
		fmt.Printf("警告: 方法声明中未找到 '{' 字符: %s\n", methodText)
		return nil
	}

	// 获取方法签名（第一个 { 之前的所有内容）
	methodSignature := strings.TrimSpace(methodText[:braceIndex])
	// TODO: 注意, 第一个参数列表中的参数很重要的, 它的作用就是找到对应的结构体，然后组成一个MethodList。
	if lengthofparalist == 0 || lengthofparalist > 3 {
		fmt.Printf("警告: 方法声明中参数列表数量错误: %s\n", methodSignature)
		return nil
	} else if lengthofparalist == 1 {
		// 只有一个ParameterList, 那么没有入参,也没有返回值
		result = &MethodDeclarationInfo{
			MethodSignature: methodSignature,
			FieldIdentifier: fieldIdentifier,
			ParameterList:   []ParameterDeclarationInfo{}, // 没有入参
			ReturnList:      []ParameterDeclarationInfo{}, // 也没有返回值
		}
	} else if lengthofparalist == 2 {
		// 第二个到底是入参还是返回值呢。
		result = &MethodDeclarationInfo{
			MethodSignature: methodSignature,
			FieldIdentifier: fieldIdentifier,
			ParameterList:   []ParameterDeclarationInfo{}, // 没有入参
			ReturnList:      []ParameterDeclarationInfo{}, // 也没有返回值
		}
	} else if lengthofparalist == 3 {
		result = &MethodDeclarationInfo{
			MethodSignature: methodSignature,
			FieldIdentifier: fieldIdentifier,
			ParameterList:   []ParameterDeclarationInfo{}, // 没有入参
			ReturnList:      []ParameterDeclarationInfo{}, // 也没有返回值
		}
	}
	return result
}

type FunctionDeclarationInfo struct {
	Identifier    string                     `json:"identifier"`
	ParameterList []ParameterDeclarationInfo `json:"parameter_list"` // 用来存储真正的参数
	ReturnList    []ParameterDeclarationInfo `json:"return_list"`    // 用来存储真正的返回值
}
