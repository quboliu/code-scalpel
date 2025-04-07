package gopersist

import (
	"encoding/csv"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
)

// WriteToCSVFile 将结构体切片写入CSV文件
//
// 参数:
//   - data: 要写入的结构体切片
//   - filePath: 目标CSV文件路径
//   - header: 是否包含表头（使用结构体字段名）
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
//	people := []Person{
//	    {Name: "张三", Age: 25},
//	    {Name: "李四", Age: 30},
//	}
//
//	// 写入到CSV文件，包含表头
//	err := WriteToCSVFile(people, "people.csv", true)
//
// 修改WriteToCSVFile函数中的表头生成部分
// 添加一个新的辅助函数来提取所有字段（包括嵌入字段）
func extractAllFields(t reflect.Type) []reflect.StructField {
	var fields []reflect.StructField

	for i := 0; i < t.NumField(); i++ {
		field := t.Field(i)

		// 处理嵌入字段
		if field.Anonymous {
			// 获取嵌入字段的类型
			fieldType := field.Type
			if fieldType.Kind() == reflect.Ptr {
				fieldType = fieldType.Elem()
			}

			// 如果是结构体，递归提取其字段
			if fieldType.Kind() == reflect.Struct {
				embeddedFields := extractAllFields(fieldType)
				fields = append(fields, embeddedFields...)
			} else {
				// 非结构体的嵌入字段直接添加
				fields = append(fields, field)
			}
		} else {
			// 非嵌入字段直接添加
			fields = append(fields, field)
		}
	}

	return fields
}

// 修改WriteToCSVFile函数
func WriteToCSVFile(data interface{}, filePath string, header bool) error {
	// 参数验证
	if filePath == "" {
		return fmt.Errorf("文件路径不能为空")
	}

	// 使用反射获取数据类型和值
	v := reflect.ValueOf(data)
	if v.Kind() != reflect.Slice {
		return fmt.Errorf("数据必须是切片类型")
	}

	// 确保目录存在
	dir := filepath.Dir(filePath)
	if dir != "." && dir != "/" {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("创建目录失败 '%s': %w", dir, err)
		}
	}

	// 创建CSV文件
	file, err := os.Create(filePath)
	if err != nil {
		return fmt.Errorf("创建CSV文件失败 '%s': %w", filePath, err)
	}
	defer file.Close()

	// 创建CSV写入器
	writer := csv.NewWriter(file)
	defer writer.Flush()

	// 如果切片为空，返回空文件
	if v.Len() == 0 {
		return nil
	}

	// 获取第一个元素的类型
	firstElem := v.Index(0)
	if firstElem.Kind() == reflect.Ptr {
		firstElem = firstElem.Elem()
	}

	// 只支持结构体类型
	if firstElem.Kind() != reflect.Struct {
		return fmt.Errorf("切片元素必须是结构体类型")
	}

	elemType := firstElem.Type()

	// 提取所有字段（包括嵌入字段）
	allFields := extractAllFields(elemType)
	numFields := len(allFields)

	// 写入表头
	if header {
		headers := make([]string, numFields)
		for i, field := range allFields {
			// 优先使用csv标签名
			csvTag := field.Tag.Get("csv")
			if csvTag != "" {
				// 处理csv标签，去除逗号后的选项
				if commaIdx := strings.Index(csvTag, ","); commaIdx > 0 {
					headers[i] = csvTag[:commaIdx]
				} else {
					headers[i] = csvTag
				}
			} else {
				// 其次使用json标签名
				jsonTag := field.Tag.Get("json")
				if jsonTag != "" {
					// 处理json标签，去除逗号后的选项
					if commaIdx := strings.Index(jsonTag, ","); commaIdx > 0 {
						headers[i] = jsonTag[:commaIdx]
					} else {
						headers[i] = jsonTag
					}
				} else {
					// 最后使用字段名
					headers[i] = field.Name
				}
			}
		}
		if err := writer.Write(headers); err != nil {
			return fmt.Errorf("写入CSV表头失败: %w", err)
		}
	}

	// 写入数据行
	for i := 0; i < v.Len(); i++ {
		elem := v.Index(i)
		if elem.Kind() == reflect.Ptr {
			elem = elem.Elem()
		}

		// 跳过非结构体元素
		if elem.Kind() != reflect.Struct {
			continue
		}

		row := make([]string, numFields)
		for j, field := range allFields {
			// 获取字段值
			var fieldValue reflect.Value

			// 处理嵌入字段
			if field.Anonymous {
				// 对于嵌入字段，直接使用其值
				fieldValue = elem.FieldByIndex(field.Index)
			} else if len(field.Index) > 1 {
				// 对于嵌套在嵌入字段中的字段，使用完整路径
				fieldValue = elem.FieldByIndex(field.Index)
			} else {
				// 对于普通字段，直接按名称获取
				fieldValue = elem.FieldByName(field.Name)
			}

			// 将字段值转换为字符串
			if fieldValue.IsValid() {
				row[j] = fmt.Sprintf("%v", fieldValue.Interface())
			} else {
				row[j] = ""
			}
		}

		if err := writer.Write(row); err != nil {
			return fmt.Errorf("写入CSV数据行失败: %w", err)
		}
	}

	return nil
}

// StructToCSVString 将结构体切片转换为CSV字符串
//
// 参数:
//   - data: 要转换的结构体切片
//   - header: 是否包含表头（使用结构体字段名）
//
// 返回值:
//   - string: CSV格式的字符串
//   - error: 转换过程中的错误信息
//
// 同样修改StructToCSVString函数中的表头生成部分
func StructToCSVString(data interface{}, header bool) (string, error) {
	// 使用反射获取数据类型和值
	v := reflect.ValueOf(data)
	if v.Kind() != reflect.Slice {
		return "", fmt.Errorf("数据必须是切片类型")
	}

	// 创建内存缓冲区
	var buf strings.Builder
	writer := csv.NewWriter(&buf)

	// 如果切片为空，返回空字符串
	if v.Len() == 0 {
		return "", nil
	}

	// 获取第一个元素的类型
	firstElem := v.Index(0)
	if firstElem.Kind() == reflect.Ptr {
		firstElem = firstElem.Elem()
	}

	// 只支持结构体类型
	if firstElem.Kind() != reflect.Struct {
		return "", fmt.Errorf("切片元素必须是结构体类型")
	}

	elemType := firstElem.Type()

	// 提取所有字段（包括嵌入字段）
	allFields := extractAllFields(elemType)
	numFields := len(allFields)

	// 写入表头
	if header {
		headers := make([]string, numFields)
		for i, field := range allFields {
			// 优先使用csv标签名
			csvTag := field.Tag.Get("csv")
			if csvTag != "" {
				// 处理csv标签，去除逗号后的选项
				if commaIdx := strings.Index(csvTag, ","); commaIdx > 0 {
					headers[i] = csvTag[:commaIdx]
				} else {
					headers[i] = csvTag
				}
			} else {
				// 其次使用json标签名
				jsonTag := field.Tag.Get("json")
				if jsonTag != "" {
					// 处理json标签，去除逗号后的选项
					if commaIdx := strings.Index(jsonTag, ","); commaIdx > 0 {
						headers[i] = jsonTag[:commaIdx]
					} else {
						headers[i] = jsonTag
					}
				} else {
					// 最后使用字段名
					headers[i] = field.Name
				}
			}
		}
		if err := writer.Write(headers); err != nil {
			return "", fmt.Errorf("写入CSV表头失败: %w", err)
		}
	}

	// 写入数据行
	for i := 0; i < v.Len(); i++ {
		elem := v.Index(i)
		if elem.Kind() == reflect.Ptr {
			elem = elem.Elem()
		}

		// 跳过非结构体元素
		if elem.Kind() != reflect.Struct {
			continue
		}

		row := make([]string, numFields)
		for j, field := range allFields {
			// 获取字段值
			var fieldValue reflect.Value

			// 处理嵌入字段
			if field.Anonymous {
				// 对于嵌入字段，直接使用其值
				fieldValue = elem.FieldByIndex(field.Index)
			} else if len(field.Index) > 1 {
				// 对于嵌套在嵌入字段中的字段，使用完整路径
				fieldValue = elem.FieldByIndex(field.Index)
			} else {
				// 对于普通字段，直接按名称获取
				fieldValue = elem.FieldByName(field.Name)
			}

			// 将字段值转换为字符串
			if fieldValue.IsValid() {
				row[j] = fmt.Sprintf("%v", fieldValue.Interface())
			} else {
				row[j] = ""
			}
		}

		if err := writer.Write(row); err != nil {
			return "", fmt.Errorf("写入CSV数据行失败: %w", err)
		}
	}

	writer.Flush()
	if err := writer.Error(); err != nil {
		return "", fmt.Errorf("刷新CSV写入器失败: %w", err)
	}

	return buf.String(), nil
}

// FilterStructFields 过滤结构体切片，只保留指定字段
//
// 参数:
//   - data: 要过滤的结构体切片
//   - fields: 要保留的字段名列表
//
// 返回值:
//   - []map[string]interface{}: 过滤后的数据（字段名到值的映射）
//   - error: 过滤过程中的错误信息
func FilterStructFields(data interface{}, fields []string) ([]map[string]interface{}, error) {
	// 使用反射获取数据类型和值
	v := reflect.ValueOf(data)
	if v.Kind() != reflect.Slice {
		return nil, fmt.Errorf("数据必须是切片类型")
	}

	// 创建字段名集合，用于快速查找
	fieldSet := make(map[string]bool)
	for _, field := range fields {
		fieldSet[field] = true
	}

	result := make([]map[string]interface{}, 0, v.Len())

	// 处理每个元素
	for i := 0; i < v.Len(); i++ {
		elem := v.Index(i)
		if elem.Kind() == reflect.Ptr {
			elem = elem.Elem()
		}

		// 跳过非结构体元素
		if elem.Kind() != reflect.Struct {
			continue
		}

		// 创建当前元素的映射
		item := make(map[string]interface{})
		elemType := elem.Type()

		// 提取所有字段（包括嵌入字段）
		allFields := extractAllFields(elemType)

		// 遍历所有字段
		for _, field := range allFields {
			fieldName := field.Name

			// 优先检查csv标签
			csvTag := field.Tag.Get("csv")
			if csvTag != "" {
				// 处理csv标签，去除逗号后的选项
				if commaIdx := strings.Index(csvTag, ","); commaIdx > 0 {
					csvTag = csvTag[:commaIdx]
				}
				fieldName = csvTag
			} else {
				// 其次检查json标签
				jsonTag := field.Tag.Get("json")
				if jsonTag != "" {
					// 处理json标签，去除逗号后的选项
					if commaIdx := strings.Index(jsonTag, ","); commaIdx > 0 {
						jsonTag = jsonTag[:commaIdx]
					}
					fieldName = jsonTag
				}
			}

			// 如果字段在指定列表中，添加到结果
			if fieldSet[fieldName] || fieldSet[field.Name] {
				// 获取字段值
				var fieldValue reflect.Value

				// 处理嵌入字段
				if field.Anonymous {
					// 对于嵌入字段，直接使用其值
					fieldValue = elem.FieldByIndex(field.Index)
				} else if len(field.Index) > 1 {
					// 对于嵌套在嵌入字段中的字段，使用完整路径
					fieldValue = elem.FieldByIndex(field.Index)
				} else {
					// 对于普通字段，直接按名称获取
					fieldValue = elem.FieldByName(field.Name)
				}

				if fieldValue.IsValid() {
					item[fieldName] = fieldValue.Interface()
				}
			}
		}

		result = append(result, item)
	}

	return result, nil
}
