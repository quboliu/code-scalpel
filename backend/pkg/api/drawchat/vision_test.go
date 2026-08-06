package drawchat

import (
	"context"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

func TestRunUnifiedPrependsVisionGrounding(t *testing.T) {
	store := newDrawRuntimeConfigStore(t)
	configureDrawVision(t, store)
	vision := &stubVisionProvider{
		available: true,
		result:    "用户标记了右侧红框内的支付节点，想改成审批节点。",
	}
	engine := &captureDrawEngine{events: doneEventChan()}
	svc := NewService(nil).WithRuntimeConfig(store)
	svc.engine = engine
	svc.visionProviderFactory = func(provider, model, baseURL, apiKey string) generationruntime.FunctionCallingProvider {
		if provider != "siliconflow" || model != "Qwen/Qwen3-VL-8B-Instruct" ||
			baseURL != "https://api.siliconflow.cn/v1" || apiKey != "vision-key" {
			t.Fatalf("unexpected resolved vision config: %s %s %s %s", provider, model, baseURL, apiKey)
		}
		return vision
	}

	events := runUnifiedForTest(t, svc, Request{
		Engine:  "drawio",
		Message: "把红框里的节点改名",
		Images:  []ImageInput{{MimeType: "image/png", DataBase64: "aW1hZ2U="}},
	})

	if engine.calls != 1 {
		t.Fatalf("RunDrawChat calls = %d, want 1", engine.calls)
	}
	if vision.calls != 1 {
		t.Fatalf("vision calls = %d, want 1", vision.calls)
	}
	if !strings.HasPrefix(engine.params.Query, annotationGroundingPrefix+"\n图像观察：\n"+vision.result+"\n\n") {
		t.Fatalf("query missing grounding prefix:\n%s", engine.params.Query)
	}
	if strings.Count(engine.params.Query, annotationGroundingPrefix) != 1 {
		t.Fatalf("query should contain one grounding block:\n%s", engine.params.Query)
	}
	if !strings.Contains(engine.params.Query, "用户消息：\n把红框里的节点改名") {
		t.Fatalf("query lost existing user message:\n%s", engine.params.Query)
	}
	if len(vision.lastReq.Messages) != 1 || len(vision.lastReq.Messages[0].Images) != 1 {
		t.Fatalf("vision request images not passed: %+v", vision.lastReq.Messages)
	}
	if len(engine.params.Images) != 0 {
		t.Fatalf("vision_aux path should not pass images to main loop: %+v", engine.params.Images)
	}
	if prompt := *vision.lastReq.Messages[0].Content; !strings.Contains(prompt, "drawio") || !strings.Contains(prompt, "把红框里的节点改名") {
		t.Fatalf("vision prompt missing engine/message: %q", prompt)
	}
	assertNoErrorEvent(t, events)
}

func TestRunUnifiedGenerationVisionPassesImagesToMainLoop(t *testing.T) {
	store := newDrawRuntimeConfigStore(t)
	configureDrawGenerationVision(t, store)
	engine := &captureDrawEngine{events: doneEventChan()}
	svc := NewService(nil).WithRuntimeConfig(store)
	svc.engine = engine
	svc.visionProviderFactory = func(provider, model, baseURL, apiKey string) generationruntime.FunctionCallingProvider {
		t.Fatalf("vision provider factory should not be called for generation vision source")
		return nil
	}

	events := runUnifiedForTest(t, svc, Request{
		Engine:  "drawio",
		Message: "把我圈出来的节点改成审批",
		Source:  annotationTestDrawioXML,
		Images:  []ImageInput{{MimeType: "image/png", DataBase64: "aW1hZ2U="}},
		Annotations: []AnnotationInput{{
			Kind:    "marquee",
			Comment: "这里是审批节点",
			Region:  &AnnotationRect{X: 0.2, Y: 0.2, W: 0.3, H: 0.3},
			Targets: []AnnotationTarget{{CellID: "n1", CellKind: "vertex", Confidence: 0.95}},
		}},
	})

	if engine.calls != 1 {
		t.Fatalf("RunDrawChat calls = %d, want 1", engine.calls)
	}
	if len(engine.params.Images) != 1 {
		t.Fatalf("main loop images len = %d, want 1", len(engine.params.Images))
	}
	if engine.params.Images[0].MediaType != "image/png" || engine.params.Images[0].DataBase64 != "aW1hZ2U=" {
		t.Fatalf("unexpected main loop image: %+v", engine.params.Images[0])
	}
	if strings.Contains(engine.params.Query, "图像观察") || strings.Contains(engine.params.Query, "用户标记了") {
		t.Fatalf("generation vision path should not prepend translated grounding:\n%s", engine.params.Query)
	}
	if !strings.Contains(engine.params.Query, annotationGroundingPrefix) ||
		!strings.Contains(engine.params.Query, "cell_id=`n1` label=`Optimizer Core`") ||
		!strings.Contains(engine.params.Query, "这里是审批节点") {
		t.Fatalf("annotation grounding should remain in query:\n%s", engine.params.Query)
	}
	assertNoErrorEvent(t, events)
}

func TestRunUnifiedImagesWithoutVisionKeepsQueryUnchanged(t *testing.T) {
	store := newDrawRuntimeConfigStore(t)
	req := Request{Engine: "drawio", Message: "把标注处加粗"}

	baselineEngine := &captureDrawEngine{events: doneEventChan()}
	baselineSvc := NewService(nil).WithRuntimeConfig(store)
	baselineSvc.engine = baselineEngine
	runUnifiedForTest(t, baselineSvc, req)

	var factoryCalled bool
	imageEngine := &captureDrawEngine{events: doneEventChan()}
	imageSvc := NewService(nil).WithRuntimeConfig(store)
	imageSvc.engine = imageEngine
	imageSvc.visionProviderFactory = func(provider, model, baseURL, apiKey string) generationruntime.FunctionCallingProvider {
		factoryCalled = true
		return &stubVisionProvider{available: true, result: "不应调用"}
	}
	events := runUnifiedForTest(t, imageSvc, Request{
		Engine:  req.Engine,
		Message: req.Message,
		Images:  []ImageInput{{MimeType: "image/png", DataBase64: "aW1hZ2U="}},
	})

	if factoryCalled {
		t.Fatal("vision provider factory should not be called when resolver is unavailable")
	}
	if imageEngine.params.Query != baselineEngine.params.Query {
		t.Fatalf("query changed without vision\nbaseline:\n%s\nwith images:\n%s", baselineEngine.params.Query, imageEngine.params.Query)
	}
	assertNoErrorEvent(t, events)
}

type stubVisionProvider struct {
	available bool
	result    string
	calls     int
	lastReq   generationruntime.ChatCompletionRequest
}

func (p *stubVisionProvider) Name() string { return "stub-vision" }

func (p *stubVisionProvider) Available() bool { return p.available }

func (p *stubVisionProvider) Complete(context.Context, generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	return &generationruntime.CompletionResult{Provider: p.Name(), Model: "stub", Content: p.result}, nil
}

func (p *stubVisionProvider) CompleteChat(_ context.Context, req generationruntime.ChatCompletionRequest) (*generationruntime.ChatCompletionResult, error) {
	p.calls++
	p.lastReq = req
	content := p.result
	return &generationruntime.ChatCompletionResult{
		Message: generationruntime.ChatMessage{Role: "assistant", Content: &content},
	}, nil
}

func (p *stubVisionProvider) CompleteChatStream(ctx context.Context, req generationruntime.ChatCompletionRequest, cb generationruntime.ChatStreamCallback) (*generationruntime.ChatCompletionResult, error) {
	res, err := p.CompleteChat(ctx, req)
	if err != nil {
		return nil, err
	}
	cb(p.result, nil, false)
	cb("", nil, true)
	return res, nil
}

type captureDrawEngine struct {
	calls  int
	params agent.DrawChatParams
	events chan agent.Event
}

func (e *captureDrawEngine) RunDrawChat(_ context.Context, p agent.DrawChatParams, _ map[string]string) (uuid.UUID, error) {
	e.calls++
	e.params = p
	return uuid.New(), nil
}

func (e *captureDrawEngine) SubscribeSession(uuid.UUID) chan agent.Event {
	return e.events
}

func (e *captureDrawEngine) UnsubscribeSession(uuid.UUID, chan agent.Event) {}

func doneEventChan() chan agent.Event {
	ch := make(chan agent.Event, 1)
	ch <- agent.Event{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}}
	close(ch)
	return ch
}

func runUnifiedForTest(t *testing.T, svc *Service, req Request) []ChatEvent {
	t.Helper()
	out := make(chan ChatEvent, 16)
	svc.runUnified(context.Background(), uuid.New(), req, out)
	close(out)
	var events []ChatEvent
	for ev := range out {
		events = append(events, ev)
	}
	return events
}

func assertNoErrorEvent(t *testing.T, events []ChatEvent) {
	t.Helper()
	for _, ev := range events {
		if ev.Type == "error" {
			t.Fatalf("unexpected error event: %+v", ev)
		}
	}
}

func newDrawRuntimeConfigStore(t *testing.T) *runtimeconfig.Store {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.AutoMigrate(&models.RuntimeConfig{}); err != nil {
		t.Fatalf("migrate runtime_configs: %v", err)
	}
	return runtimeconfig.NewStore(db, &config.Config{})
}

func configureDrawVision(t *testing.T, store *runtimeconfig.Store) {
	t.Helper()
	provider := "siliconflow"
	model := "Qwen/Qwen3-VL-8B-Instruct"
	baseURL := "https://api.siliconflow.cn/v1"
	apiKey := "vision-key"
	enabled := true
	if _, err := store.UpdateVision(context.Background(), runtimeconfig.VisionPatch{
		Provider: &provider,
		Model:    &model,
		BaseURL:  &baseURL,
		APIKey:   &apiKey,
		Enabled:  &enabled,
	}, nil); err != nil {
		t.Fatalf("configure vision: %v", err)
	}
}

func configureDrawGenerationVision(t *testing.T, store *runtimeconfig.Store) {
	t.Helper()
	provider := "openai"
	model := "gpt-4o-mini"
	baseURL := "https://api.openai.com/v1"
	apiKey := "generation-key"
	vision := true
	if _, err := store.UpdateGeneration(context.Background(), runtimeconfig.GenerationPatch{
		Provider: &provider,
		Model:    &model,
		BaseURL:  &baseURL,
		APIKey:   &apiKey,
		Vision:   &vision,
	}, nil); err != nil {
		t.Fatalf("configure generation vision: %v", err)
	}
}
