/*
 * @Author: quboliu
 * @Date: 2023-03-14 11:03:09
 * @LastEditors: quboliu
 * @LastEditTime: 2023-03-14 11:03:14
 * @Description: TODO: 这个地方有个问题，就是涉及到复杂的对象的时候，它那个单测要怎么测，要怎么写呢。
 */
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"log/slog"
	"os"
	"path/filepath"
	gopersist "scalpel/pkg/persist/go"
	printer "scalpel/pkg/printer"
	goscalpel "scalpel/pkg/surgeon/go"
	"strings"
	"sync"
	"time"

	"github.com/BurntSushi/toml"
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

	slog.Info("日志系统初始化完成", "logPath", logPath)
	fmt.Printf("日志将输出到: %s\n", logPath)
	return logFile
}

func main() {
	// 设置日志
	logFile := setupLogger()
	defer logFile.Close()

	slog.Info("程序启动")

	// 解析命令行参数
	flags := map[string]*bool{
		"printTree":    flag.Bool("tree", false, "打印语法树结构"),
		"printStats":   flag.Bool("stats", false, "打印节点类型统计"),
		"testField":    flag.Bool("field", false, "测试field_declaration提取"),
		"testType":     flag.Bool("type", false, "测试type_declaration提取"), // 其实也是适配的struct
		"testStruct":   flag.Bool("struct", false, "测试struct_declaration提取"),
		"testMethod":   flag.Bool("method", false, "测试method_declaration提取"),
		"testFunction": flag.Bool("function", false, "测试function_declaration提取"),
	}

	flag.Parse()
	slog.Debug("命令行参数解析完成")

	noFlagsSet := true
	for _, v := range flags {
		if *v {
			noFlagsSet = false
			break
		}
	}
	slog.Debug("标志状态检查", "noFlagsSet", noFlagsSet)

	args := flag.Args() // 获取所有的参数
	if len(args) < 1 {
		slog.Error("缺少必要的文件路径参数")
		fmt.Println("用法: scalpel [选项] <go_file_path>")
		fmt.Println("选项:")
		flag.PrintDefaults()
		os.Exit(1)
	}

	filePath := args[0]                              // 第一个参数是go文件路径。 TODO: 这个0就很有意思，建议去了解一下标志参数和非标志参数。但是也不用太深入。
	logParams := []interface{}{"filePath", filePath} // TODO: 在go语言中，[]interface是不是要尽量少用。
	for name, value := range flags {
		logParams = append(logParams, name, *value) // TODO: append可以一下子添加多个元素吗。
	}
	slog.Info("解析命令行参数", logParams...)
	// 检查文件是否存在
	if _, err := os.Stat(filePath); os.IsNotExist(err) {
		slog.Error("文件不存在", "filePath", filePath, "error", err)
		fmt.Printf("错误: 文件 '%s' 不存在\n", filePath)
		os.Exit(1)
	}
	// 根据输入文件路径创建对应的输出目录
	baseFileName := filepath.Base(filePath)
	// 将文件名中的.符号替换为_符号
	sanitizedFileName := strings.ReplaceAll(baseFileName, ".", "_")
	outputDir := filepath.Join("_output", sanitizedFileName)
	if err := os.MkdirAll(outputDir, 0755); err != nil {
		slog.Error("创建输出目录失败", "error", err)
		fmt.Printf("创建输出目录失败: %v\n", err)
		os.Exit(1)
	}
	slog.Info("创建输出目录成功", "outputDir", outputDir)
	// 创建分析器
	slog.Info("开始创建代码分析器", "filePath", filePath)
	goSurgeon, err := goscalpel.NewGoCodeScalpel(filePath)
	if err != nil {
		slog.Error("创建分析器失败", "error", err)
		fmt.Printf("创建分析器失败: %v\n", err)
		os.Exit(1)
	}
	slog.Info("代码分析器创建成功", "rootNodeType", goSurgeon.RootNode.Kind())

	goSurgeon.SetOutputDir(outputDir)
	tree_file_path := filepath.Join(goSurgeon.OutputDir, "tree_from_root_node.txt")
	if *flags["printTree"] || noFlagsSet {
		slog.Info("开始处理语法树结构", "outputPath", tree_file_path)
		fmt.Println("\n === 开始处理语法树结构 === ")
		if err := os.Remove(tree_file_path); err == nil || os.IsNotExist(err) {
			printer.PrintTreeStructure(
				goSurgeon.RootNode,
				string(goSurgeon.SourceCode),
				"",
				true,
				tree_file_path,
				true,
				30, // 最大文本长度
			)
			slog.Info("语法树结构打印完成")
		} else {
			slog.Error("删除旧的语法树文件失败", "error", err)
		}
	}

	statistics_file_path := filepath.Join(goSurgeon.OutputDir, "node_type_statistics.txt")
	if *flags["printStats"] || noFlagsSet {
		slog.Info("开始进行节点类型统计", "outputPath", statistics_file_path)
		fmt.Println("\n === 开始进行节点类型统计 === ")
		goSurgeon.PrintNodeTypeStatistics(true, false, statistics_file_path)
		slog.Info("节点类型统计完成")
	}

	if *flags["testField"] || noFlagsSet {
		slog.Info("开始测试field_declaration提取")
		fmt.Println("\n === 开始测试field_declaration提取 === ")
		fieldDeclarationNodes := goSurgeon.GetNodesByType("field_declaration")
		slog.Debug("获取field_declaration节点", "count", len(fieldDeclarationNodes))
		if len(fieldDeclarationNodes) > 0 {
			field_declaration_info := goscalpel.ExtractFieldDeclarationInfo(goSurgeon, fieldDeclarationNodes[0])
			fmt.Println("打印第一个field_declaration节点的提取信息:")
			gopersist.PrettyPrint(field_declaration_info, "    ")
			slog.Info("field_declaration提取完成", "nodeCount", len(fieldDeclarationNodes), "firstNodeInfo", field_declaration_info[0].Text)
		} else {
			slog.Warn("未找到field_declaration节点")
			fmt.Println("未找到field_declaration节点")
		}
	}

	var wg sync.WaitGroup
	// methodsChan := make(chan map[string][]goscalpel.MethodDeclarationInfo_v2, 1) // 这个的长度只有1, 所以如果发两次, 就是会阻塞住。
	methodsSigChan := make(chan map[string][]string, 1)

	methodsCtx, methodsCancel := context.WithTimeout(context.Background(), 30*time.Second)

	defer methodsCancel()
	slog.Debug("创建方法信息通道")

	if *flags["testFunction"] || noFlagsSet {
		wg.Add(1)
		slog.Debug("启动function_declaration提取协程")
		go func() {
			defer wg.Done()
			slog.Info("开始测试function_declaration提取")
			fmt.Println("\n === 开始测试function_declaration提取 === ")
			functionDeclarationNodes := goSurgeon.GetNodesByType("function_declaration")
			slog.Debug("获取method_declaration节点", "count", len(functionDeclarationNodes))
			if len(functionDeclarationNodes) > 0 {
				var function_declaration_info_list []*goscalpel.FunctionDeclarationInfo
				for i := 0; i < len(functionDeclarationNodes); i++ {
					slog.Debug("提取方法信息", "index", i)
					function_declaration_info := goscalpel.ExtractFunctionDeclarationInfo(goSurgeon, functionDeclarationNodes[i])
					function_declaration_info_list = append(function_declaration_info_list, function_declaration_info)
				}
				gopersist.WriteToJSONFile(function_declaration_info_list, filepath.Join(goSurgeon.OutputDir, "functions.json"), "", 0)
				gopersist.WriteToYAMLFile(function_declaration_info_list, filepath.Join(goSurgeon.OutputDir, "functions.yaml"), 2, 0)

				slog.Info("method_declaration提取完成", "nodeCount", len(functionDeclarationNodes), "methodCount", len(function_declaration_info_list))
			} else {
				slog.Warn("未找到method_declaration节点")
				fmt.Println("未找到method_declaration节点")
			}
		}()
	} // function是没有必要, 因为function不和struct绑定。

	// 旧版本的testMethod
	// if *flags["testMethod"] || noFlagsSet {
	// 	wg.Add(1)
	// 	slog.Debug("启动method_declaration提取协程")
	// 	go func() {
	// 		defer wg.Done()
	// 		slog.Info("开始测试method_declaration提取")
	// 		fmt.Println("\n === 开始测试method_declaration提取 === ")
	// 		methodDeclarationNodes := goSurgeon.GetNodesByType("method_declaration")
	// 		slog.Debug("获取method_declaration节点", "count", len(methodDeclarationNodes))
	// 		if len(methodDeclarationNodes) > 0 {
	// 			var method_declaration_info_list []*goscalpel.MethodDeclarationInfo
	// 			for i := 0; i < len(methodDeclarationNodes); i++ {
	// 				slog.Debug("提取方法信息", "index", i)
	// 				method_declaration_info := goscalpel.ExtractMethodDeclarationInfo(goSurgeon, methodDeclarationNodes[i])
	// 				method_declaration_info_list = append(method_declaration_info_list, method_declaration_info)
	// 			}
	// 			method_declaration_info_mapper := goscalpel.GroupMethodsByReceiver(method_declaration_info_list)
	// 			slog.Debug("方法按接收器分组完成", "receiverCount", len(method_declaration_info_mapper))

	// 			gopersist.WriteToJSONFile(method_declaration_info_list, filepath.Join(goSurgeon.OutputDir, "methods.json"), "", 0)
	// 			gopersist.WriteToJSONFile(method_declaration_info_mapper, filepath.Join(goSurgeon.OutputDir, "methods_grouped.json"), "", 0)
	// 			gopersist.WriteToYAMLFile(method_declaration_info_mapper, filepath.Join(goSurgeon.OutputDir, "methods_grouped.yaml"), 2, 0)
	// 			slog.Debug("方法信息已写入文件", "jsonPath", "methods.json", "groupedPath", filepath.Join(goSurgeon.OutputDir, "methods_grouped.csv"))

	// 			methodsChan <- method_declaration_info_mapper
	// 			slog.Info("method_declaration提取完成", "nodeCount", len(methodDeclarationNodes), "methodCount", len(method_declaration_info_list))
	// 		} else {
	// 			slog.Warn("未找到method_declaration节点")
	// 			fmt.Println("未找到method_declaration节点")
	// 			methodsChan <- map[string][]goscalpel.MethodDeclarationInfo{}
	// 			slog.Debug("发送空方法映射")
	// 		}
	// 	}()
	// } else {
	// 	// 如果不执行testMethod, 发送空切片
	// 	methodsChan <- map[string][]goscalpel.MethodDeclarationInfo{}
	// 	slog.Debug("跳过method_declaration提取，发送空方法映射")
	// }

	// 旧版本的testType
	// if *flags["testType"] || noFlagsSet {
	// 	wg.Add(1)
	// 	slog.Debug("启动type_declaration提取协程")
	// 	go func() {
	// 		defer wg.Done()
	// 		slog.Info("开始测试type_declaration提取")
	// 		fmt.Println("\n === 开始测试type_declaration提取 === ")
	// 		typeDeclarationNodes := goSurgeon.GetNodesByType("type_declaration")
	// 		slog.Debug("获取type_declaration节点", "count", len(typeDeclarationNodes))
	// 		if len(typeDeclarationNodes) > 0 {
	// 			fmt.Printf("共找到 %d 个type_declaration节点\n", len(typeDeclarationNodes))
	// 			var type_declaration_info_list []goscalpel.TypeDeclarationInfo

	// 			slog.Debug("等待方法信息...")

	// 			var method_declaration_info_mapper map[string][]goscalpel.MethodDeclarationInfo
	// 			select {
	// 			case method_declaration_info_mapper = <-methodsChan:
	// 				slog.Debug("消费方法信息通道")
	// 			case <-methodsCtx.Done():
	// 				slog.Warn("消费方法信息通道超时", "error", methodsCtx.Err())
	// 			default:
	// 				slog.Warn("methodsChan已经被消费过了, 或者根本没有设置, 没什么好说的。")
	// 			}
	// 			slog.Debug("接收到方法信息", "receiverCount", len(method_declaration_info_mapper))

	// 			for i, node := range typeDeclarationNodes {
	// 				slog.Debug("提取类型信息", "index", i)
	// 				type_declaration_info := goscalpel.ExtractTypeDeclarationInfo(goSurgeon, node)
	// 				goSurgeon.BuildStructWithMethod(&type_declaration_info, method_declaration_info_mapper)
	// 				slog.Debug("关联方法到类型", "typeIdentifier", type_declaration_info.TypeIdentifier, "methodCount", len(type_declaration_info.MethodInfoList))
	// 				type_declaration_info_list = append(type_declaration_info_list, type_declaration_info)
	// 			}

	// 			gopersist.WriteToJSONFile(type_declaration_info_list, filepath.Join(goSurgeon.OutputDir, "structs.json"), "", 0)
	// 			gopersist.WriteToYAMLFile(type_declaration_info_list, filepath.Join(goSurgeon.OutputDir, "structs.yaml"), 2, 0)
	// 			slog.Debug("类型信息已写入文件", "jsonPath", filepath.Join(goSurgeon.OutputDir, "structs.json"))
	// 			slog.Info("type_declaration提取完成", "nodeCount", len(typeDeclarationNodes), "typeCount", len(type_declaration_info_list))
	// 		} else {
	// 			slog.Warn("未找到type_declaration节点")
	// 			fmt.Println("未找到type_declaration节点")
	// 			// 消费通道中的消息，避免阻塞
	// 			select {
	// 			case <-methodsChan:
	// 				slog.Debug("消费方法信息通道")
	// 			case <-methodsCtx.Done():
	// 				slog.Warn("消费方法信息通道超时", "error", methodsCtx.Err())
	// 			default:
	// 				slog.Warn("methodsChan已经被消费过了, 或者根本没有设置, 没什么好说的。")
	// 			}
	// 		}
	// 	}()
	// } else {
	// 	go func() {
	// 		select {
	// 		case <-methodsChan:
	// 			slog.Debug("跳过type_declaration提取, 消费方法信息通道")
	// 		case <-methodsCtx.Done():
	// 			slog.Warn("消费方法信息通道超时", "error", methodsCtx.Err())
	// 		default:
	// 			slog.Warn("methodsChan已经被消费过了, 或者根本没有设置, 没什么好说的。")
	// 		}
	// 	}()
	// }

	// 新版本的testMethod
	if *flags["testMethod"] || noFlagsSet {
		wg.Add(1)
		slog.Debug("启动method_declaration提取协程")
		go func() {
			defer wg.Done()
			slog.Info("开始测试method_declaration提取。")

			toml_path := "/Users/quboliu/JieziSpace/code-scalpel/query/go/method_declaration.toml"
			query_version := "method_v13"
			// target_path := "/Users/quboliu/JieziSpace/code-scalpel/experimental/test/testdata.go"

			tomlFilePath := toml_path
			tomlBytes, err := os.ReadFile(tomlFilePath)
			if err != nil {
				log.Fatalf("Error reading TOML file '%s': %v", tomlFilePath, err)
			}
			var queries map[string]string
			if terr := toml.Unmarshal(tomlBytes, &queries); terr != nil {
				// 如果解析失败，记录致命错误并退出
				log.Fatalf("Error unmarshalling TOML data from '%s': %v", tomlFilePath, err)
			}
			queryString := queries[query_version]
			methodInfos, err := goscalpel.ExtractMethodDeclarationInfo_v2(queryString, goSurgeon)

			gopersist.WriteToJSONFile(methodInfos, filepath.Join(goSurgeon.OutputDir, "methods.json"), "", 0)
			gopersist.WriteToYAMLFile(methodInfos, filepath.Join(goSurgeon.OutputDir, "methods.yaml"), 2, 0)
			slog.Debug("类型信息已写入文件", "jsonPath", filepath.Join(goSurgeon.OutputDir, "methods.json"))

			// method_declaration_info_mapper := goscalpel.GroupMethodsByReceiver_v2(methodInfos)
			method_signature_info_mapper := goscalpel.GroupMethodsByReceiver_v3(methodInfos)

			// methodsChan <- method_declaration_info_mapper
			methodsSigChan <- method_signature_info_mapper
		}()
	}
	if *flags["testFunction"] || noFlagsSet {
		wg.Add(1)
		slog.Debug("启动function_declaration提取协程")
		go func() {
			defer wg.Done()
			slog.Info("开始测试method_declaration提取。")

			toml_path := "/Users/quboliu/JieziSpace/code-scalpel/query/go/function_declaration.toml"
			query_version := "function_v1"
			// target_path := "/Users/quboliu/JieziSpace/code-scalpel/experimental/test/testdata.go"

			tomlFilePath := toml_path
			tomlBytes, err := os.ReadFile(tomlFilePath)
			if err != nil {
				log.Fatalf("Error reading TOML file '%s': %v", tomlFilePath, err)
			}
			var queries map[string]string
			if terr := toml.Unmarshal(tomlBytes, &queries); terr != nil {
				// 如果解析失败，记录致命错误并退出
				log.Fatalf("Error unmarshalling TOML data from '%s': %v", tomlFilePath, err)
			}
			queryString := queries[query_version]
			functionInfos, err := goscalpel.ExtractFunctionDeclarationInfo_v2(queryString, goSurgeon)

			gopersist.WriteToJSONFile(functionInfos, filepath.Join(goSurgeon.OutputDir, "functions.json"), "", 0)
			gopersist.WriteToYAMLFile(functionInfos, filepath.Join(goSurgeon.OutputDir, "functions.yaml"), 2, 0)
			slog.Debug("类型信息已写入文件", "jsonPath", filepath.Join(goSurgeon.OutputDir, "functions.json"))
		}()
	}

	if *flags["testStruct"] || noFlagsSet {
		wg.Add(1)
		slog.Debug("启动struct_declaration提取协程")
		go func() {
			defer wg.Done()
			slog.Info("开始测试struct_declaration提取")

			// TODO: 这三个变量后面可以考虑再优雅一点。
			toml_path := "/Users/quboliu/JieziSpace/code-scalpel/query/go/struct_declaration.toml"
			query_version := "struct_v12"
			// target_path := "/Users/quboliu/JieziSpace/code-scalpel/experimental/test/testdata.go"

			tomlFilePath := toml_path
			tomlBytes, err := os.ReadFile(tomlFilePath)
			if err != nil {
				// 如果文件读取失败，记录致命错误并退出
				log.Fatalf("Error reading TOML file '%s': %v", tomlFilePath, err)
			}
			var queries map[string]string
			if err := toml.Unmarshal(tomlBytes, &queries); err != nil {
				// 如果解析失败，记录致命错误并退出
				log.Fatalf("Error unmarshalling TOML data from '%s': %v", tomlFilePath, err)
			}
			queryString := queries[query_version]
			structInfos := goscalpel.ExtractStructDeclarationInfo(queryString, goSurgeon)

			var method_declaration_info_mapper map[string][]string
			select {
			case method_declaration_info_mapper = <-methodsSigChan:
				fmt.Println("已经接收到了方法的提取结果")
				slog.Debug("i am struct, wait for method done.")
			case <-methodsCtx.Done():
				slog.Warn("消费方法信息通道超时", "error", methodsCtx.Err())
			default:
				slog.Warn("methodsChan已经被消费过了, 或者根本没有设置, 没什么好说的。")
			}
			// fmt.Println("接收到所有的方法信息, 总共: ", len(method_declaration_info_mapper))
			// slog.Debug("接收到方法信息", "receiverCount", len(method_declaration_info_mapper))
			// fmt.Println("已经接收method_declaration_info_mapper, 每个结构的方法个数如下: ")
			// for key, value := range method_declaration_info_mapper {
			// 	fmt.Printf("类型: %s, 方法个数: %d\n", key, len(value))
			// }

			for _, structInfo := range structInfos {
				// slog.Debug("为该类型提取方法信息", "index", i)
				fmt.Println("为该类型提取方法信息, 类型: ", structInfo.TypeIdentifier)
				goSurgeon.BuildStructWithMethod_v3(structInfo, &method_declaration_info_mapper)
			}

			gopersist.WriteToJSONFile(structInfos, filepath.Join(goSurgeon.OutputDir, "structs.json"), "", 0)
			gopersist.WriteToYAMLFile(structInfos, filepath.Join(goSurgeon.OutputDir, "structs.yaml"), 2, 0)
			slog.Debug("类型信息已写入文件", "jsonPath", filepath.Join(goSurgeon.OutputDir, "structs.json"))
			// slog.Info("type_declaration提取完成", "nodeCount", len(typeDeclarationNodes), "typeCount", len(type_declaration_info_list))
		}()
	} else {
		go func() {
			select {
			case <-methodsSigChan:
				slog.Debug("跳过type_declaration提取, 消费方法信息通道")
			case <-methodsCtx.Done():
				slog.Warn("消费方法信息通道超时", "error", methodsCtx.Err())
			default:
				slog.Warn("methodsChan已经被消费过了, 或者根本没有设置, 没什么好说的。")
			}
		}()
	}
	slog.Debug("等待所有协程完成")
	wg.Wait()
	slog.Info("程序执行完成", "status", "success")
}
