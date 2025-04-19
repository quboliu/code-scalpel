package main

import (
	"fmt"
	"time"
)

// 1. 基本结构体定义
type Person struct {
	Name    string
	Age     int
	Address string
}

// 2. 带有标签的结构体
type User struct {
	ID        int       `json:"id" db:"user_id"`
	Username  string    `json:"username" db:"username"`
	Email     string    `json:"email" db:"email"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
}

// 3. 匿名字段结构体
type Employee struct {
	Person  // 匿名嵌入，"继承"Person的所有字段
	Company string
	Salary  float64
}

// 4. 嵌套结构体
type Address struct {
	Street  string
	City    string
	State   string
	ZipCode string
	Country string
}

type Customer struct {
	Name            string
	BillingAddress  Address
	ShippingAddress Address
}

// 5. 指针字段结构体
type Node struct {
	Value int
	Left  *Node
	Right *Node
}

// 6. 带有函数字段的结构体
type Handler struct {
	Name     string
	Process  func(string) string
	Validate func(string) bool
}

// 7. 带有接口字段的结构体
type Processor interface {
	Process() string
}

type Task struct {
	Name      string
	Processor Processor
}

// 8. 带有通道字段的结构体
type Worker struct {
	ID       int
	JobQueue chan string
	Results  chan string
	Done     chan bool
}

// 9. 带有映射字段的结构体
type Cache struct {
	Data     map[string]interface{}
	Expiry   map[string]time.Time
	MaxItems int
}

// 10. 带有切片字段的结构体
type Team struct {
	Name     string
	Members  []Person
	Projects []string
}

// 11. 带有数组字段的结构体
type Matrix struct {
	Data [3][3]int
	Size int
}

// 12. 空结构体
type Void struct{}

// 13. 只有方法的结构体
type Counter struct{}

func (c Counter) Count(items []string) int {
	return len(items)
}

// 14. 带有私有字段的结构体
type Account struct {
	Username string
	Email    string
	password string // 私有字段，只能在包内访问
}

// 15. 带有多个匿名嵌入的结构体
type Logger struct {
	Level string
}

type Service struct {
	Logger  // 匿名嵌入
	Person  // 匿名嵌入
	Address // 匿名嵌入
	Name    string
}

// 16. 带有指针匿名嵌入的结构体
type Manager struct {
	*Person // 指针匿名嵌入
	Team    string
}

// 17. 带有接口匿名嵌入的结构体
type Printer interface {
	Print() string
}

type Document struct {
	Printer // 接口匿名嵌入
	Title   string
}

// 18. 带有循环引用的结构体
type Parent struct {
	Name     string
	Children []*Child
}

type Child struct {
	Name   string
	Parent *Parent
}

// 19. 带有自引用的结构体
type LinkedList struct {
	Value int
	Next  *LinkedList
}

// 20. 带有复杂标签的结构体
type Product struct {
	ID          int       `json:"id" xml:"id" db:"product_id" validate:"required"`
	Name        string    `json:"name" xml:"name" db:"name" validate:"required,min=3,max=50"`
	Price       float64   `json:"price" xml:"price" db:"price" validate:"required,gt=0"`
	Description string    `json:"description,omitempty" xml:"desc,omitempty" db:"description"`
	CreatedAt   time.Time `json:"created_at" xml:"created_at" db:"created_at"`
}

// 21. 带有位字段的结构体
type Flags struct {
	IsActive   bool
	IsAdmin    bool
	IsVerified bool
}

// 22. 带有常量大小数组的结构体
type UUID struct {
	Data [16]byte
}

// 23. 带有内嵌结构体定义的结构体
type Response struct {
	Status int
	Data   struct {
		Items []string
		Count int
	}
}

// 24. 带有函数类型别名的结构体
type ProcessFunc func(string) string

type Processor2 struct {
	Name    string
	Process ProcessFunc
}

// 25. 带有类型别名字段的结构体
type UserID int
type Email string

type UserProfile struct {
	ID    UserID
	Email Email
	Name  string
}

func main() {
	// 结构体使用示例
	fmt.Println("Go结构体定义示例")
}
