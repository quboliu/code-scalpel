package goscalpel

import (
	"fmt"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// FunctionDeclarationInfo 表示函数声明的基本信息
type FunctionDeclarationInfo struct {
	Signature       string                     `json:"signature" csv:"signature" yaml:"signature"`                         // 函数的完整签名
	Identifier      string                     `json:"identifier" csv:"identifier" yaml:"identifier"`                      // 函数名
	ParameterList   []ParameterDeclarationInfo `json:"parameter_list" csv:"parameter_list" yaml:"parameter_list"`          // 参数列表
	ReturnList      []ParameterDeclarationInfo `json:"return_list" csv:"return_list" yaml:"return_list"`                   // 返回值列表
	IsVariadic      bool                       `json:"is_variadic" csv:"is_variadic" yaml:"is_variadic"`                   // 是否包含可变参数
	HasNamedReturns bool                       `json:"has_named_returns" csv:"has_named_returns" yaml:"has_named_returns"` // 是否有命名返回值
}

// MethodDeclarationInfo 表示方法声明信息，继承自FunctionDeclarationInfo
type MethodDeclarationInfo struct {
	FunctionDeclarationInfo
	ReceiverTypeIdentifier string `json:"receiver_type" csv:"receiver_type" yaml:"receiver_type"`                   // 方法所属的类型/结构体名称
	IsPointerReceiver      bool   `json:"is_pointer_receiver" csv:"is_pointer_receiver" yaml:"is_pointer_receiver"` // 是否是指针接收器
}

// ExtractFunctionsDeclarationInfo 提取函数声明信息
func ExtractFunctionDeclarationInfo(
	analyzer *GoCodeScalpel,
	funcDecl *tree_sitter.Node,
) *FunctionDeclarationInfo {
	var result *FunctionDeclarationInfo
	var parameterList []ParameterDeclarationInfo
	var returnList []ParameterDeclarationInfo
	var isVariadic bool
	var hasNamedReturns bool

	// 获取所有参数列表节点
	allParameterList := FindChildrenByKind(funcDecl, "parameter_list")
	lengthOfParaList := len(allParameterList)

	// 查找函数标识符节点, 这个是Function和Method不同的地方。
	fieldIdentNode := FindFirstDescendantByKind(funcDecl, "identifier")
	if fieldIdentNode == nil {
		fmt.Printf("警告: 未找到函数标识符\n")
		return nil
	}
	fieldIdentifier := analyzer.GetNodeText(fieldIdentNode)

	// 获取函数声明的完整文本
	funcText := analyzer.GetNodeText(funcDecl)

	// 查找第一个 { 的位置
	braceIndex := strings.Index(funcText, "{")
	if braceIndex == -1 {
		fmt.Printf("警告: 函数声明中未找到 '{' 字符: %s\n", funcText)
		return nil
	}

	// 获取函数签名（第一个 { 之前的所有内容）
	methodSignature := strings.TrimSpace(funcText[:braceIndex])

	// 检查参数列表数量
	if lengthOfParaList > 2 {
		fmt.Printf("警告: 函数声明中参数列表数量错误: %s\n", methodSignature)
		return nil
	}

	// 检查是否有可变参数
	if strings.Contains(methodSignature, "...") {
		isVariadic = true
	}

	// 检查是否有命名返回值
	if strings.Contains(methodSignature, "(") && strings.Contains(methodSignature, ")") {
		// 查找最后一个括号对，检查是否包含变量名
		lastOpenParen := strings.LastIndex(methodSignature, "(")
		lastCloseParen := strings.LastIndex(methodSignature, ")")
		if lastOpenParen < lastCloseParen && lastOpenParen != -1 {
			returnSection := methodSignature[lastOpenParen+1 : lastCloseParen]
			// 如果返回部分包含标识符和类型，则可能是命名返回值
			if strings.Contains(returnSection, " ") && !strings.HasPrefix(strings.TrimSpace(returnSection), "func(") {
				hasNamedReturns = true
			}
		}
	}

	// 处理不同数量的参数列表
	if lengthOfParaList == 0 {
		// 没有参数列表，创建空的结果
		result = &FunctionDeclarationInfo{
			Signature:       methodSignature,
			Identifier:      fieldIdentifier,
			ParameterList:   []ParameterDeclarationInfo{},
			ReturnList:      []ParameterDeclarationInfo{},
			IsVariadic:      isVariadic,
			HasNamedReturns: hasNamedReturns,
		}
	} else if lengthOfParaList == 1 {
		// 只有一个参数列表，可能是参数或返回值
		paramListNode := allParameterList[0]

		// 检查是否是返回值列表
		isReturnList := false
		if strings.Contains(methodSignature, "func") && strings.Contains(methodSignature, ")") {
			funcParenPos := strings.Index(methodSignature, "func") + 4
			closingParenPos := strings.Index(methodSignature[funcParenPos:], ")") + funcParenPos
			if closingParenPos < strings.LastIndex(methodSignature, "(") {
				isReturnList = true
			}
		}

		if isReturnList {
			// 提取返回值列表
			for i := uint(0); i < paramListNode.ChildCount(); i++ {
				child := paramListNode.Child(i)
				if child != nil && child.Kind() == "parameter_declaration" {
					returnList = append(returnList, *ExtractParameterDeclarationInfo(analyzer, child))
				}
			}
		} else {
			// 提取参数列表
			for i := uint(0); i < paramListNode.ChildCount(); i++ {
				child := paramListNode.Child(i)
				if child != nil && child.Kind() == "parameter_declaration" {
					parameterList = append(parameterList, *ExtractParameterDeclarationInfo(analyzer, child))
				}
			}
		}

		// 检查是否有单一返回值类型（非参数列表形式）
		typeIdentNode := FindFirstChildByKind(funcDecl, "type_identifier")
		if typeIdentNode != nil {
			returnList = []ParameterDeclarationInfo{
				{
					Text:           analyzer.GetNodeText(typeIdentNode),
					TypeIdentifier: analyzer.GetNodeText(typeIdentNode),
				},
			}
		}

		result = &FunctionDeclarationInfo{
			Signature:       methodSignature,
			Identifier:      fieldIdentifier,
			ParameterList:   parameterList,
			ReturnList:      returnList,
			IsVariadic:      isVariadic,
			HasNamedReturns: hasNamedReturns,
		}
	} else if lengthOfParaList == 2 {
		// 两个参数列表，一个是参数，一个是返回值
		// 提取参数列表
		paramListNode := allParameterList[0]
		for i := uint(0); i < paramListNode.ChildCount(); i++ {
			child := paramListNode.Child(i)
			if child != nil && child.Kind() == "parameter_declaration" {
				parameterList = append(parameterList, *ExtractParameterDeclarationInfo(analyzer, child))
			}
		}

		// 提取返回值列表
		returnListNode := allParameterList[1]
		for i := uint(0); i < returnListNode.ChildCount(); i++ {
			child := returnListNode.Child(i)
			if child != nil && child.Kind() == "parameter_declaration" {
				returnList = append(returnList, *ExtractParameterDeclarationInfo(analyzer, child))
			}
		}

		result = &FunctionDeclarationInfo{
			Signature:       methodSignature,
			Identifier:      fieldIdentifier,
			ParameterList:   parameterList,
			ReturnList:      returnList,
			IsVariadic:      isVariadic,
			HasNamedReturns: hasNamedReturns,
		}
	}

	return result
}

// ExtractMethodDeclarationInfo 提取方法声明信息
func ExtractMethodDeclarationInfo(
	analyzer *GoCodeScalpel,
	methodDecl *tree_sitter.Node,
) *MethodDeclarationInfo {
	var result *MethodDeclarationInfo
	var parameterList []ParameterDeclarationInfo
	var returnList []ParameterDeclarationInfo
	var receiverTypeIdentifier string
	var isPointerReceiver bool
	var isVariadic bool
	var hasNamedReturns bool

	// 获取所有参数列表节点
	allParameterList := FindChildrenByKind(methodDecl, "parameter_list") // 这个一定要从儿子那边找，因为函数体中也有可能存在parameter_list，不过那个属于孙子节点。
	lengthOfParaList := len(allParameterList)

	// 查找方法标识符节点
	fieldIdentNode := FindFirstDescendantByKind(methodDecl, "field_identifier")
	if fieldIdentNode == nil {
		fmt.Printf("警告: 未找到方法标识符\n")
		return nil
	}
	fieldIdentifier := analyzer.GetNodeText(fieldIdentNode)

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

	// 检查是否有可变参数
	if strings.Contains(methodSignature, "...") {
		isVariadic = true
	}

	// 检查是否有命名返回值
	if strings.Contains(methodSignature, "(") && strings.Contains(methodSignature, ")") {
		// 查找最后一个括号对，检查是否包含变量名
		lastOpenParen := strings.LastIndex(methodSignature, "(")
		lastCloseParen := strings.LastIndex(methodSignature, ")")
		if lastOpenParen < lastCloseParen && lastOpenParen != -1 {
			returnSection := methodSignature[lastOpenParen+1 : lastCloseParen]
			// 如果返回部分包含标识符和类型，则可能是命名返回值
			if strings.Contains(returnSection, " ") && !strings.HasPrefix(strings.TrimSpace(returnSection), "func(") {
				hasNamedReturns = true
			}
		}
	}

	// 检查参数列表数量
	if lengthOfParaList == 0 || lengthOfParaList > 3 {
		fmt.Printf("警告: 方法声明中参数列表数量异常: %s\n", methodSignature)
		return nil
	}

	// 提取接收器类型
	if lengthOfParaList > 0 {
		receiverListNode := allParameterList[0]
		receiverDeclNode := FindFirstDescendantByKind(receiverListNode, "parameter_declaration")
		if receiverDeclNode != nil {
			receiverInfo := ExtractParameterDeclarationInfo(analyzer, receiverDeclNode)
			receiverTypeIdentifier = receiverInfo.TypeIdentifier

			// 检查是否是指针接收器
			if strings.Contains(analyzer.GetNodeText(receiverDeclNode), "*") {
				isPointerReceiver = true
				// 如果是指针类型，去掉*号
				receiverTypeIdentifier = strings.TrimPrefix(receiverTypeIdentifier, "*")
			}
		}
	}

	// 处理不同数量的参数列表
	if lengthOfParaList == 1 {
		// 只有接收器，没有参数和返回值
		result = &MethodDeclarationInfo{
			FunctionDeclarationInfo: FunctionDeclarationInfo{
				Signature:       methodSignature,
				Identifier:      fieldIdentifier,
				ParameterList:   []ParameterDeclarationInfo{},
				ReturnList:      []ParameterDeclarationInfo{},
				IsVariadic:      isVariadic,
				HasNamedReturns: hasNamedReturns,
			},
			ReceiverTypeIdentifier: receiverTypeIdentifier,
			IsPointerReceiver:      isPointerReceiver,
		}
	} else if lengthOfParaList == 2 {
		// 接收器 + 参数或返回值
		typeIdentNode := FindFirstChildByKind(methodDecl, "type_identifier")

		// 检查第二个参数列表是参数还是返回值
		if typeIdentNode != nil || !strings.Contains(methodSignature, "()") {
			// 第二个是参数列表
			paramListNode := allParameterList[1]
			for i := uint(0); i < paramListNode.ChildCount(); i++ {
				child := paramListNode.Child(i)
				if child != nil && child.Kind() == "parameter_declaration" {
					parameterList = append(parameterList, *ExtractParameterDeclarationInfo(analyzer, child))
				}
			}

			// 检查是否有单一返回值类型
			if typeIdentNode != nil {
				returnList = []ParameterDeclarationInfo{
					{
						Text:           analyzer.GetNodeText(typeIdentNode),
						TypeIdentifier: analyzer.GetNodeText(typeIdentNode),
					},
				}
			}
		} else if strings.Contains(methodSignature, "()") {
			// 第二个是返回值列表
			returnListNode := allParameterList[1]
			for i := uint(0); i < returnListNode.ChildCount(); i++ {
				child := returnListNode.Child(i)
				if child != nil && child.Kind() == "parameter_declaration" {
					returnList = append(returnList, *ExtractParameterDeclarationInfo(analyzer, child))
				}
			}
		} else {
			fmt.Println("警告: 无法确定参数列表类型")
		}

		result = &MethodDeclarationInfo{
			FunctionDeclarationInfo: FunctionDeclarationInfo{
				Signature:       methodSignature,
				Identifier:      fieldIdentifier,
				ParameterList:   parameterList,
				ReturnList:      returnList,
				IsVariadic:      isVariadic,
				HasNamedReturns: hasNamedReturns,
			},
			ReceiverTypeIdentifier: receiverTypeIdentifier,
			IsPointerReceiver:      isPointerReceiver,
		}
	} else if lengthOfParaList == 3 {
		// 接收器 + 参数 + 返回值
		// 提取参数列表
		paramListNode := allParameterList[1]
		for i := uint(0); i < paramListNode.ChildCount(); i++ {
			child := paramListNode.Child(i)
			if child != nil && child.Kind() == "parameter_declaration" {
				parameterList = append(parameterList, *ExtractParameterDeclarationInfo(analyzer, child))
			}
		}

		// 提取返回值列表
		returnListNode := allParameterList[2]
		for i := uint(0); i < returnListNode.ChildCount(); i++ {
			child := returnListNode.Child(i)
			if child != nil && child.Kind() == "parameter_declaration" {
				returnList = append(returnList, *ExtractParameterDeclarationInfo(analyzer, child))
			}
		}

		result = &MethodDeclarationInfo{
			FunctionDeclarationInfo: FunctionDeclarationInfo{
				Signature:       methodSignature,
				Identifier:      fieldIdentifier,
				ParameterList:   parameterList,
				ReturnList:      returnList,
				IsVariadic:      isVariadic,
				HasNamedReturns: hasNamedReturns,
			},
			ReceiverTypeIdentifier: receiverTypeIdentifier,
			IsPointerReceiver:      isPointerReceiver,
		}
	}

	return result
}

// GroupMethodsByReceiver 根据接收器类型将方法分组
// 参数:
//   - methods: 方法声明信息切片
//
// 返回值:
//   - map[string][]*MethodDeclarationInfo: 以接收器类型为键，方法列表为值的映射
func GroupMethodsByReceiver(methods []*MethodDeclarationInfo) map[string][]MethodDeclarationInfo {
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
