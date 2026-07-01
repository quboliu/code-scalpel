package drawchat

import (
	"context"
	"fmt"
	"strings"

	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

// applyVisionGrounding is the vision_aux fallback path for text-only generation
// models. Native multimodal generation skips this translation and sends images
// directly to the main DrawAgent loop.
func (s *Service) applyVisionGrounding(ctx context.Context, req Request) (string, error) {
	images := imageInputsToParts(req.Images)
	if len(images) == 0 {
		return "", nil
	}
	if s.runtimeConfig == nil {
		return "", nil
	}

	snap, err := s.runtimeConfig.Effective(ctx)
	if err != nil {
		return "", err
	}
	providerName, model, baseURL, apiKey, available, _ := snap.ResolveVision()
	if !available {
		return "", nil
	}

	factory := s.visionProviderFactory
	if factory == nil {
		factory = runtimeconfig.NewVisionCompletionProvider
	}
	provider := factory(providerName, model, baseURL, apiKey)
	if provider == nil || !provider.Available() {
		return "", fmt.Errorf("vision provider %q is not configured", providerName)
	}

	prompt := buildVisionGroundingPrompt(req)
	result, err := provider.CompleteChat(ctx, generationruntime.ChatCompletionRequest{
		Model:       model,
		Messages:    []generationruntime.ChatMessage{{Role: "user", Content: generationruntime.TextContent(prompt), Images: images}},
		MaxTokens:   512,
		Temperature: 0.1,
	})
	if err != nil {
		return "", err
	}
	if result == nil || result.Message.Content == nil || strings.TrimSpace(*result.Message.Content) == "" {
		return "", fmt.Errorf("vision grounding returned empty description")
	}

	grounding := strings.TrimSpace(*result.Message.Content)
	return grounding, nil
}

func imageInputsToParts(inputs []ImageInput) []generationruntime.ImagePart {
	parts := make([]generationruntime.ImagePart, 0, len(inputs))
	for _, input := range inputs {
		data := strings.TrimSpace(input.DataBase64)
		if data == "" {
			continue
		}
		mimeType := strings.TrimSpace(input.MimeType)
		if mimeType == "" {
			mimeType = "image/png"
		}
		parts = append(parts, generationruntime.ImagePart{
			MediaType:  mimeType,
			DataBase64: data,
		})
	}
	return parts
}

func buildVisionGroundingPrompt(req Request) string {
	engine := strings.TrimSpace(req.Engine)
	if engine == "" {
		engine = "visual diagram"
	}
	message := strings.TrimSpace(req.Message)
	if message == "" {
		message = "（用户没有额外文字说明）"
	}
	return fmt.Sprintf("这张图片是用户当前的 %s 图画布，上面叠加了用户的批注（框选、手绘、评论）。请结合用户本轮指令和批注评论，判断用户标记了哪些元素/区域，以及希望如何修改。只输出一段简短纯文本描述，不要前言。\n\n用户指令：\n%s", engine, message)
}
