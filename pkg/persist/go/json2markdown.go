package gopersist

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io/ioutil"
	"os"
	"text/template"
)

// 示例的JSON数据结构
type Article struct {
	Title    string   `json:"title"`
	Author   string   `json:"author"`
	Date     string   `json:"date"`
	Tags     []string `json:"tags"`
	Abstract string   `json:"abstract"`
	Sections []struct {
		Heading string `json:"heading"`
		Content string `json:"content"`
	} `json:"sections"`
	Conclusion string `json:"conclusion"`
}

func main() {
	// 命令行参数: jsonFile, templateFile, outputFile
	if len(os.Args) != 4 {
		fmt.Println("Usage: json2md <jsonFile> <templateFile> <outputFile>")
		return
	}

	jsonFile := os.Args[1]
	templateFile := os.Args[2]
	outputFile := os.Args[3]

	// 读取JSON文件
	jsonData, err := ioutil.ReadFile(jsonFile)
	if err != nil {
		fmt.Printf("Error reading JSON file: %v\n", err)
		return
	}

	// 将JSON解析到结构体
	var article Article
	if err := json.Unmarshal(jsonData, &article); err != nil {
		fmt.Printf("Error parsing JSON: %v\n", err)
		return
	}

	// 读取模板文件
	tmplContent, err := ioutil.ReadFile(templateFile)
	if err != nil {
		fmt.Printf("Error reading template file: %v\n", err)
		return
	}

	// 解析模板
	tmpl, err := template.New("markdown").Parse(string(tmplContent))
	if err != nil {
		fmt.Printf("Error parsing template: %v\n", err)
		return
	}

	// 应用模板
	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, article); err != nil {
		fmt.Printf("Error executing template: %v\n", err)
		return
	}

	// 写入输出文件
	if err := ioutil.WriteFile(outputFile, buf.Bytes(), 0644); err != nil {
		fmt.Printf("Error writing output file: %v\n", err)
		return
	}

	fmt.Printf("Successfully generated Markdown to %s\n", outputFile)
}