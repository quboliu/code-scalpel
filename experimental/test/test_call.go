// package main

// import (
// 	"fmt"
// 	"strings"
// 	"time"
// )

// // 简单结构体定义
// type Person struct {
// 	Name string
// 	Age  int
// }

// // 结构体方法
// func (p *Person) SayHello() {
// 	fmt.Printf("你好，我是%s，今年%d岁\n", p.Name, p.Age)
// }

// // 带参数的结构体方法
// func (p *Person) Celebrate(event string) {
// 	fmt.Printf("%s正在庆祝%s\n", p.Name, event)
// }

// // 带返回值的结构体方法
// func (p *Person) GetInfo() string {
// 	return fmt.Sprintf("姓名：%s，年龄：%d", p.Name, p.Age)
// }

// // 普通函数
// func add(a, b int) int {
// 	return a + b
// }

// // 多返回值函数
// func divide(a, b float64) (float64, error) {
// 	if b == 0 {
// 		return 0, fmt.Errorf("除数不能为零")
// 	}
// 	return a / b, nil
// }

// // 可变参数函数
// func sum(numbers ...int) int {
// 	total := 0
// 	for _, num := range numbers {
// 		total += num
// 	}
// 	return total
// }

// func main() {
// 	// 1. 简单函数调用
// 	fmt.Println("Hello, 世界!")

// 	// 2. 带参数的函数调用
// 	result := add(5, 3)
// 	fmt.Printf("5 + 3 = %d\n", result)

// 	// 3. 链式函数调用
// 	upperText := strings.ToUpper("hello")
// 	trimmedText := strings.TrimSpace(" 测试文本 ")

// 	// 4. 带多个参数的函数调用
// 	fmt.Printf("格式化输出: %s, %d, %.2f\n", "文本", 42, 3.14)

// 	// 5. 可变参数函数调用
// 	total := sum(1, 2, 3, 4, 5)
// 	fmt.Printf("总和: %d\n", total)

// 	// 6. 函数调用作为参数
// 	fmt.Println(strings.ToLower("HELLO WORLD"))

// 	// 7. 多返回值函数调用与错误处理
// 	quotient, err := divide(10, 2)
// 	if err != nil {
// 		fmt.Println("错误:", err)
// 	} else {
// 		fmt.Printf("10 / 2 = %.2f\n", quotient)
// 	}

// 	// 8. 结构体方法调用
// 	person := Person{Name: "张三", Age: 30}
// 	person.SayHello()

// 	// 9. 带参数的结构体方法调用
// 	person.Celebrate("生日")

// 	// 10. 结构体方法调用并使用返回值
// 	info := person.GetInfo()
// 	fmt.Println(info)

// 	// 11. 包函数调用
// 	now := time.Now()
// 	fmt.Println("当前时间:", now)

// 	// 12. 匿名函数调用
// 	func(message string) {
// 		fmt.Println("匿名函数:", message)
// 	}("直接调用")

// 	// 13. 函数变量调用
// 	greet := func(name string) string {
// 		return "你好, " + name
// 	}
// 	fmt.Println(greet("李四"))

// 	// 14. 方法值调用
// 	sayHello := person.SayHello
// 	sayHello()

//		// 15. 方法表达式调用
//		personCelebrate := (*Person).Celebrate
//		personCelebrate(&person, "新年")
//	}
func main() {
	// 1. 简单函数调用
	fmt.Println("Hello, 世界!", "fuck", "hhh", max(1, 2))
}