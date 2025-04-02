package gopersist

import (
	"encoding/json"
	"fmt"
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
