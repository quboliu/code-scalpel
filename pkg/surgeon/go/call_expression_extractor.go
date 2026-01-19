package goscalpel

import (
	"errors"
	"fmt"
	"log"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// 同一个函数、方法可能被调用多次
// 那么，如何区分同一个函数的不同次调用呢，并且方法调用的先后，也是一个重要的信息。
// 用StartPosition来表示
// 想要得到一条方法调用链不是那么简单的。
// 想要完整的串起一个链，还真得是用到caller的Position。

// TODO: Go语言中，定义一个类型，当有别的非内置类型的时候，成员变量到底是用指针类型好，还是普通的类型呢。
type CallExpressionInfo struct {
	Text          string            `json:"text" yaml:"text"`                     // @call.expression
	MethodName    string            `json:"method_name" yaml:"method_name"`       // @call.method_name
	Arguments     string            `json:"arguments" yaml:"arguments"`           // @call.arguments, 我靠，这个语法这么严谨，连个空格都不能有。
	StartPosition tree_sitter.Point `json:"start_position" yaml:"start_position"` // 函数的起始位置
	// 这个Caller到底该怎么存储呢。
	Caller           *tree_sitter.Node `json:"-" yaml:"-"` // 调用者的节点, 就不导出为json和yaml了。
	CallerIdentifier string            `json:"caller_identifier" yaml:"caller_identifier"`
}

// 这个方法会不会有随着函数调用完成p被释放的问题？
// Claude3.7: 这个方法不会有随着函数调用完成p被释放的问题, Go的GC会处理好内存管理。
// TODO: 所以说, Go的GC也得好好看看, 研究一下, 到时不用看你什么解说, 直接看源代码, 做第一手懂哥。

func GetCaller(callee *tree_sitter.Node) (*tree_sitter.Node, error) {
	// 往上迭代得到第一个call_expression的跌。
	// 这儿的error没用到, 主要是我不知道获取爹的时候会得到哪些错误。
	p := callee.Parent()
	if p != nil {
		for p != nil && (p.Kind() != "function_declaration" && p.Kind() != "method_declaration") {
			// fmt.Println("看看p是什么:", p.Kind())
			p = p.Parent()
		}
	}
	// fmt.Println("看看p是什么:", p.Kind())
	// gopersist.WriteToJSONFile(&p, filepath.Join("./", "p.json"), "", 0)
	// TODO: 这个地方, 我觉得应该是要判断一下, 这个p是不是nil, 如果是nil的话, 就返回一个错误。
	if p == nil {
		return p, errors.New("something went wrong")
	}
	return p, nil
}

func ExtractCallExpressionInfoInfo(queryString string, gocodeScalpel *GoCodeScalpel) ([]*CallExpressionInfo, error) {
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
	ans := make([]*CallExpressionInfo, 0)
	for qm != nil {
		call_info, err := callmatch2info(captureNames, qm, gocodeScalpel.SourceCode)
		if err != nil {
			log.Fatalf("出问题了, %v", err)
			return nil, errors.New("something went wrong")
		}
		ans = append(ans, call_info)
		qm = qms.Next()
	}
	return ans, nil
}

// 这个也很好解决的一个事儿。
func callmatch2info(queryNames []string, qm *tree_sitter.QueryMatch, sourceCode []byte) (*CallExpressionInfo, error) {
	// 话说，如果一个函数再搞这样的一个作用域的话，和啥也不搞，直接上来一个作用域，二者的区别是什么。
	name2queryindex := make(map[string]int, len(queryNames))
	for i, capName := range queryNames {
		name2queryindex[capName] = i
	}

	capturesInqm := qm.Captures

	name2captureindexes := make(map[string][]int, len(capturesInqm)) // 不写第二个参数是不合法的?
	for i, capture := range capturesInqm {
		name := queryNames[capture.Index]
		name2captureindexes[name] = append(name2captureindexes[name], i)
	}

	// 创建空的结构体信息
	CallInfo := &CallExpressionInfo{}

	// 提取函数名称
	ExpressionNodes := qm.NodesForCaptureIndex(uint(name2queryindex[CaptureCallExpression]))
	MethodNameNodes := qm.NodesForCaptureIndex(uint(name2queryindex[CaptureCallFunctionName]))
	ArgumentsNodes := qm.NodesForCaptureIndex(uint(name2queryindex[CaptureCallArguments]))
	RecieverNodes := qm.NodesForCaptureIndex(uint(name2queryindex[CaptureCallReceiver]))

	// 参数列表可能是没有的, 这个是正确的。
	if len(ExpressionNodes) != 1 || len(MethodNameNodes) != 1 {
		return nil, fmt.Errorf("结构体名称异常, 期望1个, 实际发现ExpressionNodes %d个 MethodNameNodes %d个 ArgumentsNodes %d 个",
			len(ExpressionNodes), len(MethodNameNodes), len(ArgumentsNodes))
	}
	CallInfo.Text = ExpressionNodes[0].Utf8Text(sourceCode)
	CallInfo.MethodName = MethodNameNodes[0].Utf8Text(sourceCode)

	if len(RecieverNodes) != 0 {
		CallInfo.MethodName = RecieverNodes[0].Utf8Text(sourceCode) + "." + CallInfo.MethodName
	}
	CallInfo.Arguments = ArgumentsNodes[0].Utf8Text(sourceCode)
	CallInfo.StartPosition = ExpressionNodes[0].StartPosition()
	// TODO: 下面这行代码不够健壮, 有问题出来了。
	CallInfo.Caller, _ = GetCaller(&ExpressionNodes[0])
	// TODO: 看清楚了, 这个是FiledName, 不是NodeKind, 不要用错了, 这个方法好啊, 是个好方法。
	var IdentChildNode *tree_sitter.Node
	if CallInfo.Caller != nil {
		IdentChildNode = CallInfo.Caller.ChildByFieldName("name")
		if IdentChildNode == nil {
			fmt.Println("处理这条调用的时候出问题了，", CallInfo.Text)
			fmt.Println("Node的Setup是: ", CallInfo.Caller.ToSexp())
			return nil, fmt.Errorf("没有找到identifier")
		} else {
			CallInfo.CallerIdentifier = IdentChildNode.Utf8Text(sourceCode)
		}
	} else {
		CallInfo.CallerIdentifier = "sourceFile"
	}
	return CallInfo, nil
}

// TODO: 写一个函数, 给出调用三元组, 然后把结果写到csv文件中去。
// 还可以再写一个模块, 就是绘制三元组的图关系, 可以简单一点, 没有关系的,  这个活儿让AI去做。

// Language, SourceCode, Node。有这三个东西, 把那个函数再封装一下, 模块化一下。
