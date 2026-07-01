package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramir"
)

type drawioIRResult struct {
	Source string
	IRJSON string
}

const drawioIRSystemPrompt = `你是 code-scalpel DrawAgent 的 drawio 语义 IR 生成器。

你只输出一个 JSON object，不输出 Markdown、解释文字、代码围栏或 XML。
你绝对不要输出 mxXML、坐标、x/y/width/height、mxCell、mxGeometry。
后端会用 Graphviz 自动布局并确定性渲染 drawio mxXML。

IR JSON schema:
` + diagramir.JSONSchema + `

硬性规则：
- nodes 至少 1 个，id 简短稳定。
- edges.from / edges.to 必须引用 nodes[].id。
- groups[].members 必须引用 nodes[].id。
- shape/kind/dir 只能使用 schema 中列出的枚举；不确定时 shape 用 process，kind 用 arrow，dir 用 forward。
- direction 只用 TB/LR/BT/RL；不确定时用 TB。
- label 是纯文本，特殊字符原样写入 JSON 字符串，不要 XML 转义。`

func generateDrawioIR(ctx context.Context, llm agent.CompletionProvider, model, userPrompt string) (*diagramir.IR, string, error) {
	return completeDrawioIRWithRepair(ctx, llm, model, drawioIRSystemPrompt, userPrompt)
}

func editDrawioIR(ctx context.Context, llm agent.CompletionProvider, model, currentIR, instruction, currentSource string) (*diagramir.IR, string, error) {
	var user strings.Builder
	if strings.TrimSpace(currentIR) != "" {
		fmt.Fprintf(&user, "当前 IR JSON：\n%s\n\n", strings.TrimSpace(currentIR))
		user.WriteString("请在保持既有语义结构、id 和分组尽量稳定的前提下，只按修改指令编辑 IR。\n")
	} else {
		user.WriteString("当前没有可用 IR。请根据修改指令重新生成一份完整 drawio IR。\n")
		if strings.TrimSpace(currentSource) != "" {
			fmt.Fprintf(&user, "\n当前 drawio mxXML 仅作语义参考，不能照抄 XML：\n%s\n", clipPrompt(currentSource, 6000))
		}
	}
	fmt.Fprintf(&user, "\n修改指令：\n%s\n\n只输出修改后的完整 IR JSON object。", instruction)
	return completeDrawioIRWithRepair(ctx, llm, model, drawioIRSystemPrompt, user.String())
}

func completeDrawioIRWithRepair(ctx context.Context, llm agent.CompletionProvider, model, systemPrompt, userPrompt string) (*diagramir.IR, string, error) {
	content, err := completeDrawioIROnce(ctx, llm, model, systemPrompt, userPrompt)
	if err != nil {
		return nil, "", err
	}
	ir, parseErr := diagramir.ParseAndValidateIR([]byte(content))
	if parseErr == nil {
		jsonText, err := diagramir.MarshalIR(ir)
		if err != nil {
			return nil, "", err
		}
		return ir, jsonText, nil
	}

	repairPrompt := fmt.Sprintf(`上一版 IR JSON 校验失败。

校验错误：
%s

上一版内容：
%s

请只输出修复后的完整 IR JSON object，不要解释，不要代码围栏。`, parseErr.Error(), content)
	content, err = completeDrawioIROnce(ctx, llm, model, systemPrompt, repairPrompt)
	if err != nil {
		return nil, "", err
	}
	ir, parseErr = diagramir.ParseAndValidateIR([]byte(content))
	if parseErr != nil {
		return nil, "", fmt.Errorf("drawio IR validation failed after repair retry: %w", parseErr)
	}
	jsonText, err := diagramir.MarshalIR(ir)
	if err != nil {
		return nil, "", err
	}
	return ir, jsonText, nil
}

func completeDrawioIROnce(ctx context.Context, llm agent.CompletionProvider, model, systemPrompt, userPrompt string) (string, error) {
	res, err := llm.Complete(ctx, agent.CompletionRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
	})
	if err != nil {
		return "", err
	}
	return stripCodeFence(res.Content), nil
}

func renderDrawioIR(ctx context.Context, ir *diagramir.IR, irJSON string) (drawioIRResult, error) {
	lay, err := diagramir.Layout(ctx, ir)
	if err != nil {
		return drawioIRResult{}, err
	}
	source, err := diagramir.RenderDrawio(ir, lay)
	if err != nil {
		return drawioIRResult{}, err
	}
	if strings.TrimSpace(irJSON) == "" {
		irJSON, err = diagramir.MarshalIR(ir)
		if err != nil {
			return drawioIRResult{}, err
		}
	}
	return drawioIRResult{Source: source, IRJSON: irJSON}, nil
}

func clipPrompt(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) <= n {
		return s
	}
	return s[:n] + "\n..."
}
