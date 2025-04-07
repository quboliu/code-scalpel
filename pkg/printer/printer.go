package printer

import (
	"fmt"
	"os"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

// PrintTreeStructure 以树形图格式打印某个节点的树结构
// TODO: 这个函数传参有点复杂了，可以再优化一下。
func PrintTreeStructure(
	node *tree_sitter.Node,
	sourceCode string,
	prefix string,
	isLast bool,
	outputFile string,
	compressText bool,
	maxWords int,
) {
	// 获取节点文本
	nodeText := ""
	if node != nil {
		start, end := node.StartByte(), node.EndByte()
		if start < uint(len(sourceCode)) && end <= uint(len(sourceCode)) {
			nodeText = sourceCode[start:end]
		}
	}

	// 如果启用压缩，先进行文本压缩处理
	if compressText {
		// 移除多余的空白字符并分割成单词
		words := strings.Fields(nodeText)
		// 如果设置了 maxWords，则限制单词数量
		if maxWords > 0 && len(words) > maxWords {
			nodeText = strings.Join(words[:maxWords], " ") + "..."
		} else {
			nodeText = strings.Join(words, " ")
		}
	}

	line := prefix
	if isLast {
		line += "└── "
	} else {
		line += "├── "
	}
	line += fmt.Sprintf("%s: [%s]", node.Kind(), nodeText)

	// 不在控制台输出了。
	// fmt.Println(line)

	if outputFile != "" {
		f, err := os.OpenFile(outputFile, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
		if err == nil {
			defer f.Close()
			f.WriteString(line + "\n")
		}
	}

	newPrefix := prefix
	if isLast {
		newPrefix += "    "
	} else {
		newPrefix += "│   "
	}

	childCount := int(node.ChildCount())
	for i := 0; i < childCount; i++ {
		child := node.Child(uint(i))
		if child != nil {
			PrintTreeStructure(
				child,
				sourceCode,
				newPrefix,
				i == childCount-1,
				outputFile,
				compressText,
				maxWords,
			)
		}
	}
}
