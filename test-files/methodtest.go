package main

import (
	"context"
	"io"
	"sync"
	"time"
)

// Person 表示一个人的基本信息
type Person struct {
	Name    string
	Age     int
	Address string
	mu      sync.Mutex // 用于并发安全示例
}

// 基本方法签名 - 接收器类型

// 1. 值接收器方法 - 不修改原始结构体
func (p Person) ValueReceiver() {
	// 值接收器方法
}

// 2. 指针接收器方法 - 可以修改原始结构体
func (p *Person) PointerReceiver() {
	p.Age++ // 修改原始结构体
}

// 参数相关的方法签名

// 3. 无参数方法
func (p *Person) NoParams() {
	// 无参数
}

// 4. 单一参数方法
func (p *Person) SingleParam(age int) {
	// 单一参数
}

// 5. 多参数，不同类型
func (p *Person) MultiParams(name string, age int, active bool) {
	// 多个不同类型的参数
}

// 6. 多参数，相同类型（短声明语法）
func (p *Person) MultiSameTypeParams(name, address string, age, height int) {
	// 多个相同类型的参数
}

// 7. 可变参数方法
func (p *Person) VariadicParams(tags ...string) {
	// 可变参数
}

// 8. 混合普通参数和可变参数
func (p *Person) MixedVariadicParams(prefix string, tags ...string) {
	// 混合普通参数和可变参数
}

// 9. 命名参数（参数名称与类型分开声明）
func (p *Person) NamedParams(
	name string,
	age int,
) {
	// 参数名称与类型分开声明
}

// 返回值相关的方法签名

// 10. 无返回值方法
func (p *Person) NoReturn() {
	// 无返回值
}

// 11. 单一返回值，无命名
func (p *Person) SingleReturn() string {
	return p.Name
}

// 12. 多返回值，无命名
func (p *Person) MultiReturns() (string, int, error) {
	return p.Name, p.Age, nil
}

// 13. 单一命名返回值
func (p *Person) SingleNamedReturn() (name string) {
	name = p.Name
	return // 使用命名返回值的隐式返回
}

// 14. 多命名返回值
func (p *Person) MultiNamedReturns() (name string, age int, err error) {
	name = p.Name
	age = p.Age
	err = nil
	return // 使用命名返回值的隐式返回
}

// 15. 同类型多命名返回值
func (p *Person) MultiSameTypeNamedReturns() (firstName, lastName string, err error) {
	return "John", "Doe", nil
}

// 复杂参数和返回值类型

// 16. 复杂参数类型 - 切片
func (p *Person) SliceParam(friends []Person) {
	// 切片参数类型
}

// 17. 复杂参数类型 - 映射
func (p *Person) MapParam(attributes map[string]string) {
	// 映射参数类型
}

// 18. 复杂参数类型 - 多维切片
func (p *Person) MultiDimSliceParam(matrix [][]int) {
	// 多维切片参数
}

// 19. 复杂参数类型 - 映射套切片
func (p *Person) MapOfSlicesParam(data map[string][]int) {
	// 映射套切片参数
}

// 20. 复杂参数类型 - 切片套映射
func (p *Person) SliceOfMapsParam(data []map[string]int) {
	// 切片套映射参数
}

// 21. 指针类型参数
func (p *Person) PointerParam(friend *Person) {
	// 指针类型参数
}

// 22. 双重指针参数
func (p *Person) DoublePointerParam(friend **Person) {
	// 双重指针参数
}

// 23. 复杂返回类型 - 切片
func (p *Person) SliceReturn() []string {
	return []string{p.Name, p.Address}
}

// 24. 复杂返回类型 - 映射
func (p *Person) MapReturn() map[string]string {
	return map[string]string{"name": p.Name, "address": p.Address}
}

// 25. 复杂命名返回类型
func (p *Person) ComplexNamedReturn() (friends []Person, attributes map[string]string) {
	friends = []Person{}
	attributes = map[string]string{}
	return
}

// 函数和闭包相关

// 26. 函数类型参数
func (p *Person) FuncParam(callback func(string) bool) {
	callback(p.Name)
}

// 27. 复杂函数类型参数（多参数多返回值）
func (p *Person) ComplexFuncParam(processor func(string, int) (bool, error)) {
	processor(p.Name, p.Age)
}

// 28. 方法中的方法（闭包）
func (p *Person) MethodWithClosure() func() string {
	return func() string {
		return p.Name
	}
}

// 29. 返回多层闭包
func (p *Person) NestedClosureReturn() func(string) func(int) string {
	return func(prefix string) func(int) string {
		return func(count int) string {
			result := prefix + p.Name
			for i := 0; i < count; i++ {
				result += "!"
			}
			return result
		}
	}
}

// 接口和类型相关

// 30. 接口类型参数
func (p *Person) InterfaceParam(data interface{}) {
	// 接口类型参数 (Go 1.18前的空接口)
}

// 31. any类型参数 (Go 1.18+的空接口别名)
func (p *Person) AnyParam(data any) {
	// any类型参数
}

// 32. 特定接口类型参数
func (p *Person) SpecificInterfaceParam(reader io.Reader) {
	// 特定接口类型参数
}

// 33. 多接口类型参数
func (p *Person) MultiInterfaceParam(reader io.Reader, writer io.Writer) {
	// 多接口类型参数
}

// 34. 类型别名参数
type Age int

func (p *Person) TypeAliasParam(age Age) {
	// 类型别名参数
}

// 35. 自定义结构体参数
type Address struct {
	Street string
	City   string
}

func (p *Person) StructParam(addr Address) {
	// 结构体参数
}

// 36. 带有接口返回值
func (p *Person) InterfaceReturn() interface{} {
	return p.Name
}

// 37. 带有any返回值 (Go 1.18+)
func (p *Person) AnyReturn() any {
	return p.Name
}

// 并发和通道相关

// 38. 通道类型参数
func (p *Person) ChannelParam(notifications chan string) {
	notifications <- p.Name
}

// 39. 只读通道参数
func (p *Person) ReadOnlyChannelParam(notifications <-chan string) {
	// 只读通道参数
}

// 40. 只写通道参数
func (p *Person) WriteOnlyChannelParam(notifications chan<- string) {
	notifications <- p.Name
}

// 41. 带缓冲通道返回值
func (p *Person) BufferedChannelReturn() chan string {
	ch := make(chan string, 10)
	go func() {
		ch <- p.Name
		close(ch)
	}()
	return ch
}

// 42. 只读通道返回值
func (p *Person) ReadOnlyChannelReturn() <-chan string {
	ch := make(chan string, 1)
	go func() {
		ch <- p.Name
		close(ch)
	}()
	return ch
}

// 43. 只写通道返回值
func (p *Person) WriteOnlyChannelReturn() chan<- string {
	return make(chan string, 1)
}

// 方法链和上下文相关

// 44. 带有接收器指针的方法，返回接收器指针(方法链)
func (p *Person) ChainMethod() *Person {
	p.Age++
	return p
}

// 45. Context参数方法
func (p *Person) ContextMethod(ctx context.Context) {
	// 带有上下文的方法
}

// 46. Context与其他参数结合
func (p *Person) ContextWithParams(ctx context.Context, name string, age int) {
	// 上下文与其他参数结合的方法
}

// 特殊用例

// 47. 并发安全方法
func (p *Person) ConcurrentSafeMethod() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.Age++
}

// 48. 方法重载模拟 (Go不支持真正的重载，但可以用不同名称模拟)
func (p *Person) UpdateAge(age int) {
	p.Age = age
}

func (p *Person) UpdateAgeWithCheck(age int) error {
	if age < 0 {
		return &AgeError{message: "年龄不能为负数"}
	}
	p.Age = age
	return nil
}

// 49. 自定义错误类型
type AgeError struct {
	message string
}

func (e *AgeError) Error() string {
	return e.message
}

// 50. 带有时间相关参数
func (p *Person) TimeParam(birthDate time.Time) {
	// 时间参数
}

// 51. 匿名结构体参数
func (p *Person) AnonymousStructParam(config struct {
	UpdateName bool
	UpdateAge  bool
}) {
	// 匿名结构体参数
}

// 52. 匿名结构体返回值
func (p *Person) AnonymousStructReturn() struct {
	Name string
	Age  int
} {
	return struct {
		Name string
		Age  int
	}{
		Name: p.Name,
		Age:  p.Age,
	}
}

// 53. 带有初始化的方法 (模拟构造函数)
func NewPerson(name string, age int) *Person {
	return &Person{
		Name: name,
		Age:  age,
	}
}

// 54. 值接收器与指针接收器的等效方法 (用于对比)
func (p Person) ValueIncrementAge() Person {
	p.Age++
	return p // 返回修改后的副本
}

func (p *Person) PointerIncrementAge() *Person {
	p.Age++
	return p // 返回修改后的原对象
}

// 55. 函数参数与函数返回值结合
func (p *Person) FuncParamAndReturn(transform func(string) string) func(int) int {
	// 接收一个函数参数并返回另一个函数
	return func(n int) int {
		return n + len(transform(p.Name))
	}
}

// 56. 空参数空返回值的基本方法
func (p *Person) Basic() {
	// 最基本的方法
}

// 57. 方法字面量赋值（方法变量）
func DemonstrateMethodValue() {
	p := Person{Name: "John", Age: 30}
	nameGetter := p.SingleReturn // 方法字面量
	name := nameGetter()         // 调用方法变量
}

// 58. 嵌套结构体上的方法
type Employee struct {
	Person // 嵌入Person结构体
	Title  string
}

func (e *Employee) FullInfo() string {
	return e.Name + ", " + e.Title
}

// 59. 空方法实现接口
type Namer interface {
	Name() string
}

func (p Person) Name() string {
	return p.Name
}

// 60. 泛型方法（Go 1.18+）
type Container[T any] struct {
	Data T
}

func (c *Container[T]) Get() T {
	return c.Data
}

func (c *Container[T]) Set(data T) {
	c.Data = data
}

// 61. 数组返回值
func (p *Person) ArrayReturn() [3]string {
	return [3]string{p.Name, p.Address, "Unknown"}
}

// 62. 通道返回值
func (p *Person) ChannelReturn() chan string {
	ch := make(chan string, 1)
	go func() {
		ch <- p.Name
		close(ch)
	}()
	return ch
}

// 63. 映射返回值
func (p *Person) MapReturn() map[string]string {
	return map[string]string{"name": p.Name, "address": p.Address}
}

// 64. 结构体返回值
type Result struct {
	Name    string
	Age     int
	Address string
}

func (p *Person) StructReturn() Result {
	return Result{Name: p.Name, Age: p.Age, Address: p.Address}
}

// 65. 指针返回值
func (p *Person) PointerReturn() *Person {
	return p
}

// 66. 接口返回值
func (p *Person) InterfaceReturn() interface{} {
	return p.Name
}

// 67. any返回值 (Go 1.18+)
func (p *Person) AnyReturn() any {
	return p.Name
}

// 68. 切片返回值
func (p *Person) SliceReturn() []string {
	return []string{p.Name, p.Address}
}

// 69. 双重指针返回值
func (p *Person) DoublePointerReturn() **Person {
	return &p
}

// 70. 带有缓冲通道返回值
func (p *Person) BufferedChannelReturn() chan string {
	ch := make(chan string, 10)
	go func() {
		ch <- p.Name
		close(ch)
	}()
	return ch
}

// 71. 只读通道返回值
func (p *Person) ReadOnlyChannelReturn() <-chan string {
	ch := make(chan string, 1)
	go func() {
		ch <- p.Name
		close(ch)
	}()
	return ch
}

// 72. 只写通道返回值
func (p *Person) WriteOnlyChannelReturn() chan<- string {
	return make(chan string, 1)
}

// 73. 匿名结构体返回值
func (p *Person) AnonymousStructReturn() struct {
	Name string
	Age  int
} {
	return struct {
		Name string
		Age  int
	}{
		Name: p.Name,
		Age:  p.Age,
	}
}

// 74. 泛型返回值（Go 1.18+）
type Container[T any] struct {
	Data T
}

func (c *Container[T]) Get() T {
	return c.Data
}
 