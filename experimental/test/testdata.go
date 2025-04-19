// package main

import (
	"context"
	"io"
	"net/http"
	"sync"
	"time"
)

// import "context"

// // 结构体1：哈希表上下文
// type hashTableContext struct {
// 	rowTables     [][]*rowTable
// 	hashTable     *hashTableV2
// 	tagHelper     *tagPtrHelper
// 	memoryTracker *memory.Tracker
// }

// // 结构体2：基本类型字段的结构体
// type User struct {
// 	ID        int
// 	Name      string
// 	Age       int
// 	IsActive  bool
// 	Balance   float64
// 	CreatedAt time.Time
// }

// // 结构体3：带有标签的结构体
// type Product struct {
// 	ID          int       `json:"id" gorm:"primary_key"`
// 	Name        string    `json:"name" validate:"required"`
// 	Price       float64   `json:"price" validate:"gt=0"`
// 	Description string    `json:"description,omitempty"`
// 	CreatedAt   time.Time `json:"created_at"`
// }

// // 结构体4：地址结构体
// type Address struct {
// 	Street  string
// 	City    string
// 	State   string
// 	ZipCode string
// 	Country string
// }

// // 结构体6：带有函数类型字段的结构体
// type Handler struct {
// 	Name         string
// 	HandleFunc   func(ctx context.Context) error
// 	ValidateFunc func(input string) bool
// 	Middlewares  []func(http.Handler) http.Handler
// }

// // 结构体7：带有通道类型字段的结构体
// type Worker struct {
// 	ID         int
// 	JobQueue   chan Job
// 	ResultChan chan<- Result
// 	QuitChan   <-chan struct{}
// 	ErrChan    chan error
// }

// // 结构体8：带有接口类型字段的结构体
// type ServiceContainer struct {
// 	Logger     Logger
// 	Repository Repository
// 	Cache      Cache
// 	Validator  interface{}
// 	Handlers   map[string]http.Handler
// }

// // 结构体9：带有复杂嵌套类型的结构体
// type DataProcessor struct {
// 	Config        map[string]interface{}
// 	Transformers  []func(data []byte) ([]byte, error)
// 	Cache         map[string]map[int][]byte
// 	ResultHandler func(map[string]interface{}) ([]Result, error)
// 	Stats         map[string][]int64
// }

// // 结构体10：带有匿名字段的结构体
// type Logger struct {
// 	io.Writer
// 	Level      int
// 	Prefix     string
// 	TimeFormat string
// }

// // 结构体11：带有私有字段的结构体
// type Connection struct {
// 	URL      string
// 	username string // 私有字段
// 	password string // 私有字段
// 	timeout  time.Duration
// 	retries  int
// }

// // 结构体12：带有指针字段和切片的结构体
// type Graph struct {
// 	Nodes    []*Node
// 	Edges    []*Edge
// 	Metadata map[string]*MetaInfo
// 	Visited  map[*Node]bool
// }

// // 结构体13：带有数组类型字段的结构体
// type Matrix struct {
// 	Data    [3][3]float64
// 	Inverse [3][3]float64
// 	Det     float64
// }

// // 结构体14：带有自引用的结构体
// type TreeNode struct {
// 	Value    interface{}
// 	Parent   *TreeNode
// 	Children []*TreeNode
// 	Depth    int
// }

// // 结构体15：带有通用类型的结构体 (Go 1.18+)
// type Queue[T any] struct {
// 	Items []T
// 	Size  int
// 	Cap   int
// }

// // 结构体16：带有复杂嵌套和多级指针的结构体
// type DatabaseCluster struct {
// 	Masters   []*DatabaseNode
// 	Replicas  [][]*DatabaseNode
// 	Config    ***ClusterConfig
// 	Callbacks []func(*DatabaseNode) (**QueryResult, error)
// }

// // 结构体17：带有位字段的结构体
// type BitFlags struct {
// 	Flags uint32
// }

// // 结构体18：带有原始字节数据的结构体
// type BinaryData struct {
// 	Header  [8]byte
// 	Payload []byte
// 	CRC     uint32
// }

// // 结构体19：带有函数字段和复杂返回类型的结构体
// type APIClient struct {
// 	BaseURL    string
// 	HTTPClient *http.Client
// 	GetData    func(id string) (map[string]interface{}, error)
// 	PostData   func(data interface{}) ([]map[string][]interface{}, error)
// }

// // 结构体20：带有同步原语的结构体
// type SafeCounter struct {
// 	Mu    sync.Mutex
// 	Count int
// 	RWMu  sync.RWMutex
// 	Data  map[string]int
// 	Once  sync.Once
// 	WG    sync.WaitGroup
// }

// // 结构体21：带有上下文和取消函数的结构体
// type Task struct {
// 	ID       string
// 	Ctx      context.Context
// 	Cancel   context.CancelFunc
// 	Deadline time.Time
// 	Priority int
// }

// 结构体22：带有嵌套接口的结构体
// struct_v2可以很好的解决这个匹配问题了。
// type ServiceProvider struct {
// 	Dafh          *int
// 	Auth          auth.Provider
// 	Storage       storage.Interface
// 	EventEmitter  events.Emitter
// 	ConfigManager config.Manager
// }

// // 结构体5：嵌入式结构体
// struct_v5解决了这个问题
type Customer struct {
	ID, Rank       int
	Name           string
	Email1, Email2 string
	Address        // 嵌入式结构体
}