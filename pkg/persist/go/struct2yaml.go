package gopersist

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"
)

// PrettyPrint 将任意结构体格式化为美观的JSON字符串并打印到标准输出。
// ... 现有代码 ...

// WriteToYAMLFile 将任意结构体格式化为YAML并写入指定文件
//
// 参数:
//   - v: 要写入的结构体或其他数据类型
//   - filePath: 目标YAML文件路径
//   - indent: 缩进字符数，默认为2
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
//	err := WriteToYAMLFile(p, "person.yaml", 0, 0)
func WriteToYAMLFile(v interface{}, filePath string, indent int, perm os.FileMode) error {
	// 参数验证
	if filePath == "" {
		return fmt.Errorf("文件路径不能为空")
	}

	// 设置默认值
	if indent <= 0 {
		indent = 2 // 默认使用2个空格作为缩进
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

	// 创建YAML编码器
	file, err := os.Create(filePath)
	if err != nil {
		return fmt.Errorf("创建YAML文件失败 '%s': %w", filePath, err)
	}
	defer file.Close()

	// 配置YAML编码器
	encoder := yaml.NewEncoder(file)
	encoder.SetIndent(indent)
	defer encoder.Close()

	// 编码并写入
	if err := encoder.Encode(v); err != nil {
		return fmt.Errorf("YAML编码失败: %w", err)
	}

	// 设置文件权限
	if err := file.Chmod(perm); err != nil {
		return fmt.Errorf("设置文件权限失败 '%s': %w", filePath, err)
	}

	return nil
}

// AppendToYAMLArray 将结构体追加到YAML数组文件中
// 如果文件不存在，则创建新文件并写入单元素数组
// 如果文件存在但不是有效的YAML数组，则返回错误
//
// 参数:
//   - v: 要追加的结构体或其他数据类型
//   - filePath: 目标YAML文件路径
//   - indent: 缩进字符数，默认为2
//
// 返回值:
//   - error: 追加过程中的错误信息
func AppendToYAMLArray(v interface{}, filePath string, indent int) error {
	// 参数验证
	if filePath == "" {
		return fmt.Errorf("文件路径不能为空")
	}

	// 设置默认值
	if indent <= 0 {
		indent = 2 // 默认使用2个空格作为缩进
	}

	var array []interface{}

	// 检查文件是否存在
	_, err := os.Stat(filePath)
	if err == nil {
		// 文件存在，读取现有内容
		fileData, err := os.ReadFile(filePath)
		if err != nil {
			return fmt.Errorf("读取YAML文件失败 '%s': %w", filePath, err)
		}

		// 解析YAML数组
		if len(fileData) > 0 {
			err = yaml.Unmarshal(fileData, &array)
			if err != nil {
				return fmt.Errorf("解析YAML数组失败 '%s': %w", filePath, err)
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

	// 创建YAML编码器
	file, err := os.Create(filePath)
	if err != nil {
		return fmt.Errorf("创建YAML文件失败 '%s': %w", filePath, err)
	}
	defer file.Close()

	// 配置YAML编码器
	encoder := yaml.NewEncoder(file)
	encoder.SetIndent(indent)
	defer encoder.Close()

	// 编码并写入
	if err := encoder.Encode(array); err != nil {
		return fmt.Errorf("YAML编码失败: %w", err)
	}

	return nil
}

// PrettyYAML 将任意结构体格式化为美观的YAML字符串并返回
//
// 参数:
//   - v: 要格式化的结构体或其他数据类型
//   - indent: 缩进字符数，默认为2
//
// 返回值:
//   - string: 格式化后的YAML字符串
//   - error: 格式化过程中的错误信息
func PrettyYAML(v interface{}, indent int) (string, error) {
	if indent <= 0 {
		indent = 2 // 默认使用2个空格作为缩进
	}

	// 使用内存缓冲区
	var buf bytes.Buffer
	encoder := yaml.NewEncoder(&buf)
	encoder.SetIndent(indent)

	// 编码到内存
	if err := encoder.Encode(v); err != nil {
		return "", fmt.Errorf("YAML编码失败: %w", err)
	}

	encoder.Close()
	return buf.String(), nil
}
