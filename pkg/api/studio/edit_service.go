package studio

import (
	"context"
	"errors"
	"fmt"
	"strings"

	generation "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

// Errors returned by EditService, mapped to HTTP status by the handler.
var (
	ErrEditUnsupportedType  = errors.New("studio edit: unsupported file_type")
	ErrEditInvalidInput     = errors.New("studio edit: invalid input")
	ErrEditLLMUnavailable   = errors.New("studio edit: generation provider is not configured")
	ErrEditCompletionFailed = errors.New("studio edit: completion failed")
	ErrEditEmptyResponse    = errors.New("studio edit: model returned empty content")
)

const (
	// editedSourceMarker separates the rationale from the full edited source in
	// the model reply. Distinctive enough not to collide with document content.
	editedSourceMarker  = "===CODE_SCALPEL_EDITED_SOURCE==="
	editMaxOutputTokens = 8192
	editTemperature     = 0.2
)

// sourceBackedFileTypes return their full edited source from the model.
var sourceBackedFileTypes = map[string]bool{
	"markdown": true,
	"mermaid":  true,
	"d2":       true,
	"markmap":  true,
	"graphviz": true,
	"plantuml": true,
}

// visualFileTypes are suggestion-only (the v1 decision: never auto-edit the
// JSON/XML behind a visual canvas).
var visualFileTypes = map[string]bool{
	"excalidraw": true,
	"drawio":     true,
}

func isSourceBackedType(ft string) bool { return sourceBackedFileTypes[ft] }
func isKnownFileType(ft string) bool    { return sourceBackedFileTypes[ft] || visualFileTypes[ft] }

// ChatCompleter is the subset of the runtime LLM the edit service needs. The
// concrete *runtimeconfig.DynamicCompletionProvider (the same resolution
// doc-creation uses) satisfies it; it resolves the model itself.
type ChatCompleter interface {
	Available() bool
	CompleteChatStreamEvents(ctx context.Context, req generation.ChatCompletionRequest) (<-chan generation.ChatStreamEvent, error)
}

// ModelCapabilityResolver reports the resolved default model and whether it
// accepts image input. The concrete *runtimeconfig.Store satisfies it.
type ModelCapabilityResolver interface {
	ResolvedGenerationModel(ctx context.Context) string
	SupportsVision(ctx context.Context) bool
}

// EditService backs POST /studio/edit and GET /studio/capabilities.
type EditService struct {
	llm  ChatCompleter
	caps ModelCapabilityResolver
}

// NewEditService builds an EditService. Either dependency may be nil in tests;
// Capabilities reports vision=false and Edit returns ErrEditLLMUnavailable.
func NewEditService(llm ChatCompleter, caps ModelCapabilityResolver) *EditService {
	return &EditService{llm: llm, caps: caps}
}

// Capabilities reports the resolved model and its vision capability so the
// frontend can toggle image capture and the "视觉未配置" notice.
func (s *EditService) Capabilities(ctx context.Context) CapabilitiesResponse {
	if s == nil || s.caps == nil {
		return CapabilitiesResponse{}
	}
	return CapabilitiesResponse{
		Vision: s.caps.SupportsVision(ctx),
		Model:  s.caps.ResolvedGenerationModel(ctx),
	}
}

// StreamEdit runs one annotation-driven edit turn against the runtime LLM and
// returns DrawChat-shaped SSE events.
func (s *EditService) StreamEdit(ctx context.Context, req EditRequest) (<-chan EditEvent, error) {
	chatReq, sourceBacked, useVision, err := s.buildChatRequest(ctx, req)
	if err != nil {
		return nil, err
	}

	eventCh, err := s.llm.CompleteChatStreamEvents(ctx, chatReq)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrEditCompletionFailed, err)
	}

	out := make(chan EditEvent, 16)
	go s.emitStreamEvents(ctx, eventCh, sourceBacked, useVision, out)
	return out, nil
}

func (s *EditService) buildChatRequest(ctx context.Context, req EditRequest) (generation.ChatCompletionRequest, bool, bool, error) {
	fileType := strings.ToLower(strings.TrimSpace(req.FileType))
	if !isKnownFileType(fileType) {
		return generation.ChatCompletionRequest{}, false, false, fmt.Errorf("%w: %q", ErrEditUnsupportedType, req.FileType)
	}
	// Empty source is allowed: an instruction on a blank document means "write from
	// scratch" (generation), which uses the same edited-source return path.
	if strings.TrimSpace(req.Instruction) == "" && len(req.Annotations) == 0 {
		return generation.ChatCompletionRequest{}, false, false, fmt.Errorf("%w: instruction or annotations required", ErrEditInvalidInput)
	}
	if s == nil || s.llm == nil || !s.llm.Available() {
		return generation.ChatCompletionRequest{}, false, false, ErrEditLLMUnavailable
	}

	visionCapable := s.caps != nil && s.caps.SupportsVision(ctx)
	imageParts := toImageParts(req.Images)
	useVision := visionCapable && len(imageParts) > 0

	sourceBacked := isSourceBackedType(fileType)
	engine := ""
	if req.Engine != nil {
		engine = strings.TrimSpace(*req.Engine)
	}

	userMsg := generation.ChatMessage{
		Role:    "user",
		Content: generation.TextContent(buildUserPrompt(fileType, engine, req.Source, req.Annotations, req.Instruction)),
	}
	if useVision {
		userMsg.Images = imageParts
	}
	messages := []generation.ChatMessage{
		{Role: "system", Content: generation.TextContent(buildSystemPrompt(fileType, engine, sourceBacked))},
		userMsg,
	}

	return generation.ChatCompletionRequest{
		Messages:    messages,
		MaxTokens:   editMaxOutputTokens,
		Temperature: editTemperature,
	}, sourceBacked, useVision, nil
}

func (s *EditService) emitStreamEvents(ctx context.Context, eventCh <-chan generation.ChatStreamEvent, sourceBacked, useVision bool, out chan<- EditEvent) {
	defer close(out)
	send := func(ev EditEvent) bool {
		select {
		case <-ctx.Done():
			return false
		case out <- ev:
			return true
		}
	}

	if !send(EditEvent{Type: "agent.thought", Data: map[string]string{"text": "正在生成编辑结果…"}}) {
		return
	}

	var raw strings.Builder
	var streamedSource strings.Builder
	emittedSourceLen := 0
	markerSeen := false

	for ev := range eventCh {
		switch ev.Type {
		case "text_delta":
			if ev.Text == "" {
				continue
			}
			raw.WriteString(ev.Text)
			if !sourceBacked {
				if !send(EditEvent{Type: "source.delta", Data: map[string]string{"chunk": ev.Text}}) {
					return
				}
				continue
			}
			src, ok := partialEditedSource(raw.String())
			if !ok {
				continue
			}
			markerSeen = true
			if len(src) > emittedSourceLen {
				delta := src[emittedSourceLen:]
				emittedSourceLen = len(src)
				streamedSource.WriteString(delta)
				if !send(EditEvent{Type: "source.delta", Data: map[string]string{"chunk": delta}}) {
					return
				}
			}
		case "error":
			msg := "AI edit failed"
			if ev.Error != nil {
				msg = ev.Error.Error()
			}
			_ = send(EditEvent{Type: "error", Data: map[string]string{"message": msg}})
			return
		}
	}

	content := strings.TrimSpace(raw.String())
	if content == "" {
		_ = send(EditEvent{Type: "error", Data: map[string]string{"message": ErrEditEmptyResponse.Error()}})
		return
	}

	if !sourceBacked {
		if !send(EditEvent{Type: "source.final", Data: EditResponse{EditedSource: nil, Rationale: content, VisionUsed: useVision}}) {
			return
		}
		_ = send(EditEvent{Type: "done", Data: nil})
		return
	}

	edited, rationale := splitEditedSource(content)
	if markerSeen {
		edited = streamedSource.String()
	} else if edited != "" {
		if !send(EditEvent{Type: "source.delta", Data: map[string]string{"chunk": edited}}) {
			return
		}
	}
	final := EditResponse{Source: &edited, EditedSource: &edited, Rationale: rationale, VisionUsed: useVision}
	if !send(EditEvent{Type: "source.final", Data: final}) {
		return
	}
	_ = send(EditEvent{Type: "done", Data: nil})
}

func partialEditedSource(content string) (string, bool) {
	idx := strings.Index(content, editedSourceMarker)
	if idx < 0 {
		return "", false
	}
	return strings.TrimLeft(content[idx+len(editedSourceMarker):], " \t\r\n"), true
}

func toImageParts(imgs []EditImage) []generation.ImagePart {
	out := make([]generation.ImagePart, 0, len(imgs))
	for _, im := range imgs {
		if strings.TrimSpace(im.DataBase64) == "" {
			continue
		}
		out = append(out, generation.ImagePart{MediaType: im.MediaType, DataBase64: im.DataBase64})
	}
	return out
}

func buildSystemPrompt(fileType, engine string, sourceBacked bool) string {
	target := fileType
	if engine != "" {
		target = fmt.Sprintf("%s（引擎 %s）", fileType, engine)
	}
	if !sourceBacked {
		var b strings.Builder
		b.WriteString("你是 Code Scalpel Studio 的图形审阅助手。\n")
		fmt.Fprintf(&b, "用户在一个 file_type=%s 的可视化图（其底层是 JSON/XML，无法可靠地手工编辑）上添加了批注（annotations）并给出了修改指令（instruction）。\n\n", target)
		b.WriteString("任务：不要尝试输出或修改该图的 JSON/XML 源码。\n")
		b.WriteString("请只用自然语言给出一段清晰、可执行的修改建议，说明用户应如何在编辑器里调整这张图，以满足这些批注与指令。")
		return b.String()
	}

	var b strings.Builder
	b.WriteString("你是 Code Scalpel Studio 的源码编辑助手。\n")
	fmt.Fprintf(&b, "用户在一个 file_type=%s 的源码上添加了批注（annotations）并给出了修改指令（instruction）。\n", target)
	b.WriteString("每条批注里：selected_text 是被指向的原文片段，comment 是用户对该片段的诉求。\n\n")
	b.WriteString("任务：依据这些批注与指令，对源码做出最小且正确的修改。\n\n")
	b.WriteString("硬性要求：\n")
	b.WriteString("1. 必须返回【完整】的修改后源码（整份文件，不是 diff、片段或省略号）。\n")
	fmt.Fprintf(&b, "2. 保持原有的 %s 语法/格式，不要切换成其它格式。\n", fileType)
	b.WriteString("3. 源码部分不要包裹 Markdown 代码围栏，也不要在源码里夹杂解释文字。\n\n")
	b.WriteString("输出格式（严格遵守）：先用一两句话简述你做了哪些改动，然后单独一行输出下面这个哨兵标记，标记之后直接给出完整的修改后源码：\n")
	b.WriteString(editedSourceMarker)
	return b.String()
}

func buildUserPrompt(fileType, engine, source string, annotations []EditAnnotation, instruction string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "[file_type] %s\n", fileType)
	if engine != "" {
		fmt.Fprintf(&b, "[engine] %s\n", engine)
	}
	b.WriteString("\n[当前源码]\n")
	if strings.TrimSpace(source) == "" {
		b.WriteString("（空文档，请按指令从零创作完整内容）")
	} else {
		b.WriteString(source)
	}
	b.WriteString("\n\n")

	fmt.Fprintf(&b, "[批注]（共 %d 条）\n", len(annotations))
	if len(annotations) == 0 {
		b.WriteString("（无批注）\n")
	}
	for i, a := range annotations {
		kind := strings.TrimSpace(a.MarkKind)
		if kind == "" {
			kind = "annotation"
		}
		fmt.Fprintf(&b, "%d. [%s]", i+1, kind)
		if a.SelectedText != nil && strings.TrimSpace(*a.SelectedText) != "" {
			fmt.Fprintf(&b, " 选中文本: %q", strings.TrimSpace(*a.SelectedText))
		}
		fmt.Fprintf(&b, " → 诉求: %s\n", strings.TrimSpace(a.Comment))
	}

	b.WriteString("\n[修改指令]\n")
	if strings.TrimSpace(instruction) == "" {
		b.WriteString("（无，仅依据批注）")
	} else {
		b.WriteString(strings.TrimSpace(instruction))
	}
	return b.String()
}

// splitEditedSource separates the rationale and the full edited source using
// the sentinel marker. Falls back to treating the whole reply as source.
func splitEditedSource(content string) (edited, rationale string) {
	if idx := strings.Index(content, editedSourceMarker); idx >= 0 {
		rationale = strings.TrimSpace(content[:idx])
		edited = stripCodeFence(strings.TrimSpace(content[idx+len(editedSourceMarker):]))
		return edited, rationale
	}
	return stripCodeFence(strings.TrimSpace(content)), ""
}

// stripCodeFence removes a single outer ```...``` fence if the model wrapped
// the whole source in one. Conservative: only strips when both ends are fenced.
func stripCodeFence(s string) string {
	t := strings.TrimSpace(s)
	if !strings.HasPrefix(t, "```") || !strings.HasSuffix(t, "```") {
		return s
	}
	nl := strings.IndexByte(t, '\n')
	if nl < 0 {
		return s
	}
	body := strings.TrimSuffix(strings.TrimRight(t[nl+1:], "\n"), "```")
	return strings.TrimRight(body, "\n")
}
