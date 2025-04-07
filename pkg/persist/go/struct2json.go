package gopersist

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

// PrettyPrint 将任意结构体格式化为美观的JSON字符串并打印到标准输出。
//
// 参数:
//   - v: 要格式化的结构体或其他数据类型
//   - indent: 缩进字符串，可以是空格或制表符。若为空，默认使用4个空格
//
// 返回值:
//   - error: 格式化过程中的错误信息
//
// 示例:
//
//	type Person struct {
//	    Name string
//	    Age  int
//	}
//
//	p := Person{Name: "张三", Age: 25}
//
//	// 使用默认缩进（4个空格）
//	err := PrettyPrint(p, "")
//	// 输出:
//	// {
//	//     "Name": "张三",
//	//     "Age": 25
//	// }
//
//	// 使用制表符缩进
//	err = PrettyPrint(p, "\t")
//	// 输出:
//	// {
//	//	"Name": "张三",
//	//	"Age": 25
//	// }
func PrettyPrint(v interface{}, indent string) error {
	if indent == "" {
		indent = "    " // 默认使用4个空格作为缩进
	}

	jsonData, err := json.MarshalIndent(v, "", indent)
	if err != nil {
		return fmt.Errorf("JSON格式化失败: %w", err)
	}

	fmt.Println(string(jsonData))
	return nil
}

// PrettyString 将任意结构体格式化为美观的JSON字符串并返回
// indent: 缩进字符串，可以是空格或制表符，如"    "或"\t"
func PrettyString(v interface{}, indent string) (string, error) {
	if indent == "" {
		indent = "    " // 默认使用4个空格作为缩进
	}

	jsonData, err := json.MarshalIndent(v, "", indent)
	if err != nil {
		return "", fmt.Errorf("JSON格式化失败: %w", err)
	}

	return string(jsonData), nil
}

// WriteToJSONFile 将任意结构体格式化为JSON并写入指定文件
//
// 参数:
//   - v: 要写入的结构体或其他数据类型
//   - filePath: 目标JSON文件路径
//   - indent: 缩进字符串，可以是空格或制表符。若为空，默认使用4个空格
//   - perm: 文件权限，如0644。若为0，默认使用0644
//
// 返回值:
//   - error: 写入过程中的错误信息
//
// 示例:
//
//	type Person struct {
//	    Name string
//	    Age  int
//	}
//
//	p := Person{Name: "张三", Age: 25}
//
//	// 写入到文件，使用默认缩进和权限
//	err := WriteToJSONFile(p, "person.json", "", 0)
func WriteToJSONFile(v interface{}, filePath string, indent string, perm os.FileMode) error {
	// 参数验证
	if filePath == "" {
		return fmt.Errorf("文件路径不能为空")
	}

	// 设置默认值
	if indent == "" {
		indent = "    " // 默认使用4个空格作为缩进
	}
	if perm == 0 {
		perm = 0644 // 默认使用0644权限
	}

	// 确保目录存在
	dir := filepath.Dir(filePath)
	if dir != "." && dir != "/" {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("创建目录失败 '%s': %w", dir, err)
		}
	}

	// 格式化为JSON
	jsonData, err := json.MarshalIndent(v, "", indent)
	if err != nil {
		return fmt.Errorf("JSON格式化失败: %w", err)
	}

	// 写入文件
	err = os.WriteFile(filePath, jsonData, perm)
	if err != nil {
		return fmt.Errorf("写入JSON文件失败 '%s': %w", filePath, err)
	}

	return nil
}

// AppendToJSONArray 将结构体追加到JSON数组文件中
// 如果文件不存在，则创建新文件并写入单元素数组
// 如果文件存在但不是有效的JSON数组，则返回错误
//
// 参数:
//   - v: 要追加的结构体或其他数据类型
//   - filePath: 目标JSON文件路径
//   - indent: 缩进字符串，可以是空格或制表符。若为空，默认使用4个空格
//
// 返回值:
//   - error: 追加过程中的错误信息
func AppendToJSONArray(v interface{}, filePath string, indent string) error {
	// 参数验证
	if filePath == "" {
		return fmt.Errorf("文件路径不能为空")
	}

	// 设置默认值
	if indent == "" {
		indent = "    " // 默认使用4个空格作为缩进
	}

	var array []interface{}

	// 检查文件是否存在
	_, err := os.Stat(filePath)
	if err == nil {
		// 文件存在，读取现有内容
		fileData, err := os.ReadFile(filePath)
		if err != nil {
			return fmt.Errorf("读取JSON文件失败 '%s': %w", filePath, err)
		}

		// 解析JSON数组
		if len(fileData) > 0 {
			err = json.Unmarshal(fileData, &array)
			if err != nil {
				return fmt.Errorf("解析JSON数组失败 '%s': %w", filePath, err)
			}
		}
	} else if !os.IsNotExist(err) {
		// 存在其他错误
		return fmt.Errorf("检查文件状态失败 '%s': %w", filePath, err)
	}
	// 文件不存在的情况下，array保持为空数组

	// 追加新元素
	array = append(array, v)

	// 确保目录存在
	dir := filepath.Dir(filePath)
	if dir != "." && dir != "/" {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("创建目录失败 '%s': %w", dir, err)
		}
	}

	// 格式化为JSON
	jsonData, err := json.MarshalIndent(array, "", indent)
	if err != nil {
		return fmt.Errorf("JSON格式化失败: %w", err)
	}

	// 写入文件
	err = os.WriteFile(filePath, jsonData, 0644)
	if err != nil {
		return fmt.Errorf("写入JSON文件失败 '%s': %w", filePath, err)
	}

	return nil
}
