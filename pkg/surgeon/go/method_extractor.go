package goscalpel

import (
	"fmt"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// FunctionDeclarationInfo 表示函数声明的基本信息
type FunctionDeclarationInfo struct {
	MethodSignature string                     `json:"method_signature" csv:"method_signature" yaml:"method_signature"`    // 函数的完整签名
	FieldIdentifier string                     `json:"field_identifier" csv:"field_identifier" yaml:"field_identifier"`    // 函数名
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
func ExtractFunctionsDeclarationInfo(
	analyzer *GoCodeScalpel,
	funcDecl *tree_sitter.Node,
) *FunctionDeclarationInfo {
	var result *FunctionDeclarationInfo
	var parameterList []ParameterDeclarationInfo
	var returnList []ParameterDeclarationInfo
	var isVariadic bool
	var hasNamedReturns bool

	// 获取所有参数列表节点
	allParameterList := FindDescendantsByKind(funcDecl, "parameter_list")
	lengthOfParaList := len(allParameterList)

	// 查找函数标识符节点
	fieldIdentNode := FindFirstDescendantByKind(funcDecl, "field_identifier")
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
			MethodSignature: methodSignature,
			FieldIdentifier: fieldIdentifier,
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
		typeIdentNode := findFirstChildByKind(funcDecl, "type_identifier")
		if typeIdentNode != nil {
			returnList = []ParameterDeclarationInfo{
				{
					Text:           analyzer.GetNodeText(typeIdentNode),
					TypeIdentifier: analyzer.GetNodeText(typeIdentNode),
				},
			}
		}

		result = &FunctionDeclarationInfo{
			MethodSignature: methodSignature,
			FieldIdentifier: fieldIdentifier,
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
			MethodSignature: methodSignature,
			FieldIdentifier: fieldIdentifier,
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
	allParameterList := FindDescendantsByKind(methodDecl, "parameter_list")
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

e	// 检查参数列表数量
	if lengthOfParaList == 0 {
		fmt.Printf("警告: 方法声明中未找到参数列表: %s\n", methodSignature)
		return nil
	}

	// 处理函数类型参数和返回值的特殊情况
	// 函数类型可能包含额外的参数列表，需要特殊处理
	if lengthOfParaList > 3 {
		// 检查是否包含函数类型
		if strings.Contains(methodSignature, "func(") {
			// 重新分析参数列表
			receiverList, paramList, returnList := analyzeParameterLists(analyzer, allParameterList, methodSignature)
			
			// 提取接收器类型
			receiverTypeIdentifier, isPointerReceiver = extractReceiverInfo(analyzer, receiverList)
			
			// 提取参数列表
			parameterList = extractParameters(analyzer, paramList)
			
			// 提取返回值列表
			returnList = extractReturnValues(analyzer, returnList, methodSignature)
			
			result = &MethodDeclarationInfo{
				FunctionDeclarationInfo: FunctionDeclarationInfo{
					MethodSignature: methodSignature,
					FieldIdentifier: fieldIdentifier,
					ParameterList:   parameterList,
					ReturnList:      returnList,
					IsVariadic:      isVariadic,
					HasNamedReturns: hasNamedReturns,
				},
				ReceiverTypeIdentifier: receiverTypeIdentifier,
				IsPointerReceiver:      isPointerReceiver,
			}
			
			return result
		}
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
				MethodSignature: methodSignature,
				FieldIdentifier: fieldIdentifier,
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
		typeIdentNode := findFirstChildByKind(methodDecl, "type_identifier")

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
				MethodSignature: methodSignature,
				FieldIdentifier: fieldIdentifier,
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
				MethodSignature: methodSignature,
				FieldIdentifier: fieldIdentifier,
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

// 新增辅助函数

// analyzeParameterLists 分析复杂方法的参数列表
func analyzeParameterLists(
	analyzer *GoCodeScalpel,
	allLists []*tree_sitter.Node,
	signature string,
) (receiverList, paramList, returnList []*tree_sitter.Node) {
	// 第一个参数列表总是接收器
	receiverList = []*tree_sitter.Node{allLists[0]}
	
	// 查找方法参数的开始和结束位置
	methodNameEnd := strings.Index(signature, "(")
	if methodNameEnd == -1 {
		return
	}
	
	// 找到接收器后的第一个左括号位置
	firstParamStart := signature[methodNameEnd:]
	
	// 计算括号的嵌套层级，找到真正的参数列表
	var paramListNode *tree_sitter.Node
	var returnListNode *tree_sitter.Node
	
	// 从第二个参数列表开始分析
	for i := 1; i < len(allLists); i++ {
		listText := analyzer.GetNodeText(allLists[i])
		
		// 如果还没找到参数列表，且当前列表不是函数类型的一部分
		if paramListNode == nil && !isPartOfFunctionType(listText, signature, allLists[i], analyzer) {
			paramListNode = allLists[i]
			paramList = []*tree_sitter.Node{paramListNode}
		} else if paramListNode != nil && returnListNode == nil && !isPartOfFunctionType(listText, signature, allLists[i], analyzer) {
			// 如果已找到参数列表，但还没找到返回值列表
			returnListNode = allLists[i]
			returnList = []*tree_sitter.Node{returnListNode}
		}
	}
	
	return
}

// isPartOfFunctionType 判断参数列表是否是函数类型的一部分
func isPartOfFunctionType(listText, signature string, node *tree_sitter.Node, analyzer *GoCodeScalpel) bool {
	// 检查父节点是否为函数类型
	parent := node.Parent()
	if parent != nil && (parent.Kind() == "function_type" || strings.Contains(parent.Kind(), "func")) {
		return true
	}
	
	// 检查节点文本是否在函数类型声明中
	nodeStart := node.StartByte()
	nodeText := analyzer.GetNodeText(node)
	
	// 在签名中查找 "func(" 的位置
	funcTypePos := strings.Index(signature, "func(")
	if funcTypePos == -1 {
		return false
	}
	
	// 检查节点是否在函数类型声明的范围内
	return nodeStart > uint32(funcTypePos)
}

// extractReceiverInfo 提取接收器信息
func extractReceiverInfo(analyzer *GoCodeScalpel, receiverList []*tree_sitter.Node) (string, bool) {
	if len(receiverList) == 0 {
		return "", false
	}
	
	receiverListNode := receiverList[0]
	receiverDeclNode := FindFirstDescendantByKind(receiverListNode, "parameter_declaration")
	if receiverDeclNode == nil {
		return "", false
	}
	
	receiverInfo := ExtractParameterDeclarationInfo(analyzer, receiverDeclNode)
	receiverTypeIdentifier := receiverInfo.TypeIdentifier
	
	// 检查是否是指针接收器
	isPointerReceiver := strings.Contains(analyzer.GetNodeText(receiverDeclNode), "*")
	if isPointerReceiver {
		// 如果是指针类型，去掉*号
		receiverTypeIdentifier = strings.TrimPrefix(receiverTypeIdentifier, "*")
	}
	
	return receiverTypeIdentifier, isPointerReceiver
}

// extractParameters 提取参数列表
func extractParameters(analyzer *GoCodeScalpel, paramList []*tree_sitter.Node) []ParameterDeclarationInfo {
	var parameterList []ParameterDeclarationInfo
	
	if len(paramList) == 0 {
		return parameterList
	}
	
	paramListNode := paramList[0]
	for i := uint(0); i < paramListNode.ChildCount(); i++ {
		child := paramListNode.Child(i)
		if child != nil && child.Kind() == "parameter_declaration" {
			parameterList = append(parameterList, *ExtractParameterDeclarationInfo(analyzer, child))
		}
	}
	
	return parameterList
}

// extractReturnValues 提取返回值列表
func extractReturnValues(analyzer *GoCodeScalpel, returnList []*tree_sitter.Node, methodSignature string) []ParameterDeclarationInfo {
	var returnValueList []ParameterDeclarationInfo
	
	// 如果有明确的返回值列表节点
	if len(returnList) > 0 {
		returnListNode := returnList[0]
		for i := uint(0); i < returnListNode.ChildCount(); i++ {
			child := returnListNode.Child(i)
			if child != nil && child.Kind() == "parameter_declaration" {
				returnValueList = append(returnValueList, *ExtractParameterDeclarationInfo(analyzer, child))
			}
		}
		return returnValueList
	}
	
	// 检查是否有函数类型返回值
	if strings.Contains(methodSignature, ") func(") {
		// 提取函数返回值类型
		returnStart := strings.LastIndex(methodSignature, ") ")
		if returnStart != -1 {
			returnType := strings.TrimSpace(methodSignature[returnStart+2:])
			returnValueList = append(returnValueList, ParameterDeclarationInfo{
				Text:           returnType,
				TypeIdentifier: returnType,
			})
		}
	}
	
	// 检查是否有单一返回值类型
	if len(returnValueList) == 0 {
		lastParenPos := strings.LastIndex(methodSignature, ")")
		if lastParenPos != -1 && lastParenPos < len(methodSignature)-1 {
			returnType := strings.TrimSpace(methodSignature[lastParenPos+1:])
			if returnType != "" && returnType != "{" {
				returnValueList = append(returnValueList, ParameterDeclarationInfo{
					Text:           returnType,
					TypeIdentifier: returnType,
				})
			}
		}
	}
	
	return returnValueList
}
