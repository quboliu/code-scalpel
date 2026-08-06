package routine

import (
	"context"
	"fmt"
	"sort"
	"sync"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Handler 是「纯规则 / 确定性」例程内核（ADR 0017 决策三 A 档）——
// 平台作者用 Go 预写、用户/Cody 只能挑+填参的具名能力。绝不执行用户任意代码（多租户 RCE）。
type Handler interface {
	// Key 是注册表里的唯一标识，存进 routines.handler_key。
	Key() string
	// Title / Description 供 UI 与 Cody 挑选时展示。
	Title() string
	Description() string
	// ParamsSchema 声明入参，供 UI 表单与 Cody 填参 + 服务端校验。
	ParamsSchema() []ParamSpec
	// Run 以 owner 身份确定性执行。summary 进 RoutineRun.OutputSummary。
	// 副作用受 A 档约束：只读 + 写 owner 自己地盘 + 站内通知，禁删除/发布/外呼。
	Run(ctx context.Context, deps HandlerDeps, in HandlerInput) (summary string, err error)
}

// ParamSpec 描述一个 handler 入参。
type ParamSpec struct {
	Name        string   `json:"name"`
	Type        string   `json:"type"` // string / integer / boolean / array
	Required    bool     `json:"required"`
	Description string   `json:"description"`
	Enum        []string `json:"enum,omitempty"`
}

// HandlerInput 是一次 handler 执行的输入。
type HandlerInput struct {
	OwnerID   uuid.UUID
	ProjectID *uuid.UUID
	RoutineID uuid.UUID
	RunID     uuid.UUID
	Params    map[string]any
}

// HandlerDeps 注入 handler 执行所需的平台依赖（按需扩展）。
type HandlerDeps struct {
	DB *gorm.DB
}

// HandlerRegistry 是预制 handler 的注册表（平台启动时 seed）。
type HandlerRegistry struct {
	mu       sync.RWMutex
	handlers map[string]Handler
}

// NewHandlerRegistry 创建空注册表。
func NewHandlerRegistry() *HandlerRegistry {
	return &HandlerRegistry{handlers: make(map[string]Handler)}
}

// Register 登记一个 handler；重复 key 报错。
func (r *HandlerRegistry) Register(h Handler) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.handlers[h.Key()]; ok {
		return fmt.Errorf("routine handler already registered: %s", h.Key())
	}
	r.handlers[h.Key()] = h
	return nil
}

// MustRegister 同 Register，失败 panic（启动期 seed 用）。
func (r *HandlerRegistry) MustRegister(h Handler) {
	if err := r.Register(h); err != nil {
		panic(err)
	}
}

// Get 取一个 handler。
func (r *HandlerRegistry) Get(key string) (Handler, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	h, ok := r.handlers[key]
	return h, ok
}

// HandlerSpec 是 handler 的可序列化描述（供 UI / Cody / API 列举可选内核）。
type HandlerSpec struct {
	Key         string      `json:"key"`
	Title       string      `json:"title"`
	Description string      `json:"description"`
	Params      []ParamSpec `json:"params"`
}

// Specs 返回全部 handler 的 DTO 描述（按 key 排序）。
func (r *HandlerRegistry) Specs() []HandlerSpec {
	hs := r.List()
	out := make([]HandlerSpec, 0, len(hs))
	for _, h := range hs {
		out = append(out, HandlerSpec{Key: h.Key(), Title: h.Title(), Description: h.Description(), Params: h.ParamsSchema()})
	}
	return out
}

// List 返回按 key 排序的全部 handler（供 UI / Cody 列举可选内核）。
func (r *HandlerRegistry) List() []Handler {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]Handler, 0, len(r.handlers))
	for _, h := range r.handlers {
		out = append(out, h)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Key() < out[j].Key() })
	return out
}
