package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_go "github.com/tree-sitter/tree-sitter-go/bindings/go"
)

// TODO: 目前代码可能存在的一个缺陷: 成段的注释被切割的七零八落去翻译，效果肯定不好。
// 这边对代码的组织还是有待解决。

// 简单的翻译函数，实际应用中可替换为调用翻译API
func translateComment(comment string) string {
	// 这里只是一个模拟翻译的示例
	// 实际应用中应该调用翻译API
	translations := map[string]string{
		"// This is a comment": "// 这是一条注释",
		"// Hello world":       "// 你好世界",
		"/* Block comment */":  "/* 块注释 */",
	}

	// 移除注释符号进行翻译
	cleanComment := strings.TrimSpace(comment)
	if trans, ok := translations[cleanComment]; ok {
		return trans
	}

	// 如果没有预设翻译，返回原文 + 模拟翻译
	return comment + " [翻译: 这是一条模拟翻译结果]"
}

func main() {
	if len(os.Args) < 2 {
		fmt.Println("Usage: go run comment_translator.go <path_to_go_file>")
		os.Exit(1)
	}

	filePath := os.Args[1]
	outputDir := "_translated_output"

	// 创建输出目录
	if err := os.MkdirAll(outputDir, 0755); err != nil {
		fmt.Printf("创建输出目录失败: %v\n", err)
		os.Exit(1)
	}

	// 读取源文件
	sourceCode, err := os.ReadFile(filePath)
	if err != nil {
		fmt.Printf("读取文件失败: %v\n", err)
		os.Exit(1)
	}

	// 设置解析器
	parser := tree_sitter.NewParser()
	defer parser.Close()
	parser.SetLanguage(tree_sitter.NewLanguage(tree_sitter_go.Language()))

	// 解析代码
	tree := parser.Parse(sourceCode, nil)
	defer tree.Close()
	rootNode := tree.RootNode()

	// 提取所有注释
	comments := extractComments(rootNode, sourceCode)

	// 创建翻译对照文件
	createTranslationFile(comments, filepath.Join(outputDir, "comments_translation.txt"))

	// 创建带翻译的新源文件
	createTranslatedSourceFileWithNewLines(filePath, sourceCode, comments, outputDir)

	fmt.Println("处理完成！")
	fmt.Printf("翻译对照文件: %s\n", filepath.Join(outputDir, "comments_translation.txt"))
	fmt.Printf("翻译后的源文件: %s\n", filepath.Join(outputDir, filepath.Base(filePath)))
}

// 提取所有注释节点
func extractComments(rootNode *tree_sitter.Node, sourceCode []byte) []CommentInfo {
	var comments []CommentInfo

	// 递归查找所有注释节点
	var traverse func(*tree_sitter.Node)
	traverse = func(node *tree_sitter.Node) {
		if node.Kind() == "comment" {
			startByte := node.StartByte()
			endByte := node.EndByte()

			if startByte >= 0 && endByte >= 0 && startByte < endByte && uint32(len(sourceCode)) >= uint32(endByte) {
				originalText := string(sourceCode[startByte:endByte])
				translatedText := translateComment(originalText)

				comments = append(comments, CommentInfo{
					Node:           node,
					OriginalText:   originalText,
					TranslatedText: translatedText,
					StartByte:      uint32(startByte),
					EndByte:        uint32(endByte),
				})
			}
		}

		// 递归处理子节点
		for i := 0; i < int(node.ChildCount()); i++ {
			child := node.Child(uint(i))
			if child != nil {
				traverse(child)
			}
		}
	}

	traverse(rootNode)
	return comments
}

// 注释信息结构
type CommentInfo struct {
	Node           *tree_sitter.Node
	OriginalText   string
	TranslatedText string
	StartByte      uint32
	EndByte        uint32
}

// 创建翻译对照文件
func createTranslationFile(comments []CommentInfo, outputPath string) {
	file, err := os.Create(outputPath)
	if err != nil {
		fmt.Printf("创建翻译对照文件失败: %v\n", err)
		return
	}
	defer file.Close()

	for i, comment := range comments {
		fmt.Fprintf(file, "--- Comment %d ---\n", i+1)
		fmt.Fprintf(file, "Original: %s\n", comment.OriginalText)
		fmt.Fprintf(file, "Translated: %s\n\n", comment.TranslatedText)
	}
}

// 创建带翻译的新源文件，翻译内容作为新行添加
func createTranslatedSourceFileWithNewLines(filePath string, sourceCode []byte, comments []CommentInfo, outputDir string) {
	// 将源代码转换为字符串，并按行分割
	sourceLines := strings.Split(string(sourceCode), "\n")

	// 获取每个注释所在的行号
	commentLineMap := make(map[int]CommentInfo)
	for _, comment := range comments {
		// 计算注释开始位置的行号
		lineNum := 0
		pos := 0
		for i, line := range sourceLines {
			if uint32(pos+len(line)) >= comment.StartByte {
				lineNum = i
				break
			}
			// +1 是为了计入换行符
			pos += len(line) + 1
		}
		commentLineMap[lineNum] = comment
	}

	// 创建新的源代码行
	var newSourceLines []string
	for i, line := range sourceLines {
		newSourceLines = append(newSourceLines, line)

		// 如果当前行有注释，添加翻译行
		if comment, ok := commentLineMap[i]; ok {
			// 获取当前行的缩进
			indent := ""
			for _, c := range line {
				if c == ' ' || c == '\t' {
					indent += string(c)
				} else {
					break
				}
			}

			// 创建翻译行，保持相同的缩进
			translationLine := indent + "// 译: " + strings.TrimSpace(strings.TrimPrefix(comment.TranslatedText, comment.OriginalText))
			newSourceLines = append(newSourceLines, translationLine)
		}
	}

	// 将新的源代码行合并为一个字符串
	newSourceCode := strings.Join(newSourceLines, "\n")

	// 写入新文件
	outputPath := filepath.Join(outputDir, filepath.Base(filePath))
	if err := os.WriteFile(outputPath, []byte(newSourceCode), 0644); err != nil {
		fmt.Printf("写入翻译后的源文件失败: %v\n", err)
	}
}
