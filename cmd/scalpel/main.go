/*
 * @Author: quboliu
 * @Date: 2023-03-14 11:03:09
 * @LastEditors: quboliu
 * @LastEditTime: 2023-03-14 11:03:14
 * @Description: TODO: 这个地方有个问题，就是涉及到复杂的对象的时候，它那个单测要怎么测，要怎么写呢。
 */
package main

import (
	"flag"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	gopersist "scalpel/pkg/persist/go"
	printer "scalpel/pkg/printer"
	goscalpel "scalpel/pkg/surgeon/go"
	"time"
)

func setupLogger() *os.File {
	// 创建日志目录
	logDir := "_output/logs"
	if err := os.MkdirAll(logDir, 0755); err != nil {
		fmt.Printf("创建日志目录失败: %v\n", err)
		os.Exit(1)
	}

	// 创建日志文件，使用时间戳命名
	timestamp := time.Now().Format("2006-01-02_15-04-05")
	logPath := filepath.Join(logDir, fmt.Sprintf("scalpel_%s.log", timestamp))
	logFile, err := os.Create(logPath)
	if err != nil {
		fmt.Printf("创建日志文件失败: %v\n", err)
		os.Exit(1)
	}

	// 配置slog
	opts := &slog.HandlerOptions{
		Level: slog.LevelDebug,
	}
	handler := slog.NewJSONHandler(logFile, opts)
	logger := slog.New(handler)
	slog.SetDefault(logger)

	fmt.Printf("日志将输出到: %s\n", logPath)
	return logFile
}

func main() {
	// 设置日志
	logFile := setupLogger()
	defer logFile.Close()

	slog.Info("程序启动")

	// 解析命令行参数
	printTree := flag.Bool("tree", false, "打印语法树结构")
	printStats := flag.Bool("stats", false, "打印节点类型统计")
	testField := flag.Bool("field", false, "测试field_declaration提取")
	testType := flag.Bool("type", false, "测试type_declaration提取")

	flag.Parse()
	args := flag.Args() // 获取所有的参数
	if len(args) < 1 {
		slog.Error("缺少必要的文件路径参数")
		fmt.Println("用法: scalpel [选项] <go_file_path>")
		fmt.Println("选项:")
		flag.PrintDefaults()
		os.Exit(1)
	}

	filePath := args[0] // 第一个参数是go文件路径。 TODO: 这个0就很有意思，建议去了解一下标志参数和非标志参数。但是也不用太深入。
	slog.Info("解析命令行参数", "filePath", filePath, "printTree", *printTree,
		"printStats", *printStats, "testField", *testField, "testType", *testType)

	// 检查文件是否存在
	if _, err := os.Stat(filePath); os.IsNotExist(err) {
		slog.Error("文件不存在", "filePath", filePath, "error", err)
		fmt.Printf("错误: 文件 '%s' 不存在\n", filePath)
		os.Exit(1)
	}

	// 创建分析器
	slog.Info("开始创建代码分析器", "filePath", filePath)
	goSurgeon, err := goscalpel.NewGoCodeScalpel(filePath)
	if err != nil {
		slog.Error("创建分析器失败", "error", err)
		fmt.Printf("创建分析器失败: %v\n", err)
		os.Exit(1)
	}
	slog.Info("代码分析器创建成功")

	noFlagsSet := !(*printTree || *printStats || *testField || *testType)

	tree_file_path := "_output/tree_from_root_node.txt"
	if *printTree || noFlagsSet {
		slog.Info("开始打印语法树结构", "outputPath", tree_file_path)
		fmt.Println("\n === 开始打印语法树结构 === ")
		if err := os.Remove(tree_file_path); err == nil || os.IsNotExist(err) {
			printer.PrintTreeStructure(
				goSurgeon.RootNode,
				goSurgeon.SourceCode,
				"",
				true,
				tree_file_path,
				true,
				10,
			)
			slog.Info("语法树结构打印完成")
		} else {
			slog.Error("删除旧的语法树文件失败", "error", err)
		}
	}

	statistics_file_path := "_output/node_type_statistics.txt"
	if *printStats || noFlagsSet {
		slog.Info("开始打印节点类型统计", "outputPath", statistics_file_path)
		fmt.Println("\n === 开始打印节点类型统计 === ")
		goSurgeon.PrintNodeTypeStatistics(true, statistics_file_path)
		slog.Info("节点类型统计打印完成")
	}

	if *testField || noFlagsSet {
		slog.Info("开始测试field_declaration提取")
		fmt.Println("\n === 开始测试field_declaration提取 === ")
		fieldDeclarationNodes := goSurgeon.GetNodesByType("field_declaration")
		if len(fieldDeclarationNodes) > 0 {
			field_declaration_info := goscalpel.ExtractFieldDeclarationInfo(goSurgeon, fieldDeclarationNodes[0])
			fmt.Println("打印第一个field_declaration节点的原始信息:")
			gopersist.PrettyPrint(fieldDeclarationNodes[0], "    ")
			fmt.Println("打印第一个field_declaration节点的提取信息:")
			gopersist.PrettyPrint(field_declaration_info, "    ")
			slog.Info("field_declaration提取完成", "nodeCount", len(fieldDeclarationNodes))
		} else {
			slog.Warn("未找到field_declaration节点")
			fmt.Println("未找到field_declaration节点")
		}
	}

	if *testType || noFlagsSet {
		slog.Info("开始测试type_declaration提取")
		fmt.Println("\n === 开始测试type_declaration提取 === ")
		typeDeclarationNodes := goSurgeon.GetNodesByType("type_declaration")
		if len(typeDeclarationNodes) > 0 {
			type_declaration_info := goscalpel.ExtractTypeDeclarationInfo(goSurgeon, typeDeclarationNodes[0])
			fmt.Println("打印第一个type_declaration节点的原始信息:")
			gopersist.PrettyPrint(typeDeclarationNodes[0], "    ")
			fmt.Println("打印第一个type_declaration节点的提取信息:")
			gopersist.PrettyPrint(type_declaration_info, "    ")
			slog.Info("type_declaration提取完成", "nodeCount", len(typeDeclarationNodes))
		} else {
			slog.Warn("未找到type_declaration节点")
			fmt.Println("未找到type_declaration节点")
		}
	}

	slog.Info("程序执行完成")
}
