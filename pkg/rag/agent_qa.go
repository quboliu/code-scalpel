package rag

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

// AgentQAMaxSteps is the maximum number of tool-use steps for a single QA turn.
const AgentQAMaxSteps = 8

// QAEvent is emitted during the agentic QA loop for streaming to the frontend.
type QAEvent struct {
	Type string `json:"type"` // "thinking", "tool_start", "tool_result", "answering", "delta", "done"
	Data any    `json:"data"`
}

// QAEventCallback is called for each event during the agentic QA loop.
type QAEventCallback func(event QAEvent)

// AgentQAResult is the final output of the agentic QA pipeline.
type AgentQAResult struct {
	Answer   string             `json:"answer"`
	Steps    []QAStepInfo       `json:"steps"`
	Sources  []RetrievalSource  `json:"sources,omitempty"`
	Pipeline PipelineMetadata   `json:"pipeline"`
}

// QAStepInfo records a single tool-use step for the frontend execution chain.
type QAStepInfo struct {
	ToolName   string `json:"tool_name"`
	Reasoning  string `json:"reasoning"`
	Status     string `json:"status"` // "success" or "failed"
	Output     string `json:"output,omitempty"`
	Error      string `json:"error,omitempty"`
	DurationMs int64  `json:"duration_ms"`
}

// AgentQAPipeline runs a ReAct tool-use loop for QA, reusing the agent's tools.
type AgentQAPipeline struct {
	llmProvider generation.CompletionProvider
	llmModel    string
	executor    agent.ToolExecutor
	retriever   *HybridRetriever
	assembler   *ContextAssembler
}

// NewAgentQAPipeline creates the agentic QA pipeline.
func NewAgentQAPipeline(
	llmProvider generation.CompletionProvider,
	llmModel string,
	executor agent.ToolExecutor,
	retriever *HybridRetriever,
	assembler *ContextAssembler,
) *AgentQAPipeline {
	return &AgentQAPipeline{
		llmProvider: llmProvider,
		llmModel:    llmModel,
		executor:    executor,
		retriever:   retriever,
		assembler:   assembler,
	}
}

// Run executes the agentic QA pipeline: RAG retrieval → ReAct tool loop → synthesis.
func (p *AgentQAPipeline) Run(
	ctx context.Context,
	projectID string,
	question string,
	history []generation.Message,
	eventCb QAEventCallback,
) (*AgentQAResult, error) {
	if p.llmProvider == nil || !p.llmProvider.Available() {
		return nil, fmt.Errorf("LLM provider is not configured")
	}

	pipelineStart := time.Now()
	var pipelineSteps []PipelineStep
	if eventCb == nil {
		eventCb = func(QAEvent) {}
	}

	// Step 1: RAG retrieval for initial context
	var ragContext string
	var sources []RetrievalSource
	if p.retriever != nil {
		retrieveStart := time.Now()
		results, meta, err := p.retriever.Retrieve(ctx, projectID, question, 10)
		if err != nil {
			slog.Warn("RAG retrieval failed", "error", err)
		} else if len(results) > 0 {
			if meta != nil {
				if meta.VectorHits > 0 {
					pipelineSteps = append(pipelineSteps, PipelineStep{
						Name: "向量语义检索", Channel: "vector",
						HitCount: meta.VectorHits, DurationMs: meta.VectorMs,
					})
				}
				if meta.KeywordHits > 0 {
					pipelineSteps = append(pipelineSteps, PipelineStep{
						Name: "全文关键词检索", Channel: "keyword",
						HitCount: meta.KeywordHits, DurationMs: meta.KeywordMs,
					})
				}
				if meta.GraphHits > 0 {
					pipelineSteps = append(pipelineSteps, PipelineStep{
						Name: "图谱邻居扩展", Channel: "graph",
						HitCount: meta.GraphHits, DurationMs: meta.GraphMs,
					})
				}
				pipelineSteps = append(pipelineSteps, PipelineStep{
					Name: "三路 RRF 融合", Channel: "rerank",
					HitCount: meta.FusedTotal, DurationMs: meta.FusionMs,
				})
			} else {
				pipelineSteps = append(pipelineSteps, PipelineStep{
					Name: "检索", Channel: "vector",
					HitCount: len(results), DurationMs: time.Since(retrieveStart).Milliseconds(),
				})
			}

			// Assemble context
			if p.assembler != nil {
				assembled, aErr := p.assembler.Assemble(ctx, projectID, results, "")
				if aErr == nil {
					ragContext = assembled
				}
			}

			for _, r := range results {
				sources = append(sources, RetrievalSource{
					Name:          r.Name,
					QualifiedName: r.QualifiedName,
					EntityType:    r.EntityType,
					File:          r.File,
					StartLine:     r.StartLine,
					EndLine:       r.EndLine,
					Score:         r.Score,
					Source:        r.Source,
				})
			}
		}
	}

	// Step 2: ReAct tool-use loop
	toolInfos := p.executor.ListToolInfos()
	systemPrompt := buildQAAgentSystemPrompt(toolInfos, ragContext, AgentQAMaxSteps)

	var stepHistory []qaStepRecord
	var qaSteps []QAStepInfo

	for round := 0; round < AgentQAMaxSteps; round++ {
		// Plan: ask LLM what to do next
		planStart := time.Now()
		userPrompt := buildQAPlannerUserPrompt(projectID, question, stepHistory, round, AgentQAMaxSteps)

		planResult, err := p.llmProvider.Complete(ctx, generation.CompletionRequest{
			Model:        p.llmModel,
			SystemPrompt: systemPrompt,
			UserPrompt:   userPrompt,
			History:      history,
		})
		if err != nil {
			slog.Error("QA planner LLM call failed", "error", err)
			break
		}

		action, err := parseQAPlannerResponse(planResult.Content)
		if err != nil {
			slog.Warn("QA planner response parse failed", "error", err, "content", planResult.Content)
			break
		}

		// If done, proceed to synthesis
		if action.Done {
			eventCb(QAEvent{Type: "thinking", Data: map[string]string{
				"reasoning": action.Reasoning,
				"status":    "done",
			}})
			break
		}

		// Emit thinking event
		eventCb(QAEvent{Type: "thinking", Data: map[string]string{
			"reasoning": action.Reasoning,
			"tool":      action.ToolName,
		}})

		// Act: execute tool
		eventCb(QAEvent{Type: "tool_start", Data: map[string]string{
			"tool_name": action.ToolName,
			"reasoning": action.Reasoning,
		}})

		toolStart := time.Now()
		argsJSON := string(action.ToolArgs)
		// Inject project_id if not present
		argsJSON = injectProjectID(argsJSON, projectID)

		output, execErr := p.executor.Execute(ctx, action.ToolName, argsJSON)
		toolDuration := time.Since(toolStart).Milliseconds()

		step := QAStepInfo{
			ToolName:   action.ToolName,
			Reasoning:  action.Reasoning,
			DurationMs: toolDuration,
		}
		record := qaStepRecord{
			Number:   round + 1,
			ToolName: action.ToolName,
		}

		if execErr != nil {
			step.Status = "failed"
			step.Error = execErr.Error()
			record.Status = "failed"
			record.Error = execErr.Error()
		} else {
			step.Status = "success"
			// Truncate output for frontend display
			if len(output) > 3000 {
				step.Output = output[:2500] + "\n...(已截断)...\n" + output[len(output)-400:]
			} else {
				step.Output = output
			}
			record.Status = "success"
			record.Output = output
		}

		qaSteps = append(qaSteps, step)
		stepHistory = append(stepHistory, record)

		eventCb(QAEvent{Type: "tool_result", Data: step})

		pipelineSteps = append(pipelineSteps, PipelineStep{
			Name:       fmt.Sprintf("工具: %s", action.ToolName),
			Channel:    "tool",
			DurationMs: toolDuration,
			Detail:     action.Reasoning,
		})

		_ = time.Since(planStart)
	}

	// Step 3: Synthesize final answer
	eventCb(QAEvent{Type: "answering", Data: nil})

	synthStart := time.Now()
	answer, err := p.synthesizeAnswer(ctx, question, stepHistory, ragContext, history)
	if err != nil {
		return nil, fmt.Errorf("synthesis failed: %w", err)
	}
	pipelineSteps = append(pipelineSteps, PipelineStep{
		Name:       "LLM 综合推理",
		Channel:    "llm",
		DurationMs: time.Since(synthStart).Milliseconds(),
	})

	return &AgentQAResult{
		Answer:  answer,
		Steps:   qaSteps,
		Sources: sources,
		Pipeline: PipelineMetadata{
			Steps:   pipelineSteps,
			TotalMs: time.Since(pipelineStart).Milliseconds(),
		},
	}, nil
}

// RunStream is like Run but streams the final answer token by token.
func (p *AgentQAPipeline) RunStream(
	ctx context.Context,
	projectID string,
	question string,
	history []generation.Message,
	eventCb QAEventCallback,
	tokenCb generation.StreamCallback,
) (*AgentQAResult, error) {
	if p.llmProvider == nil || !p.llmProvider.Available() {
		return nil, fmt.Errorf("LLM provider is not configured")
	}

	pipelineStart := time.Now()
	var pipelineSteps []PipelineStep
	if eventCb == nil {
		eventCb = func(QAEvent) {}
	}

	// Step 1: RAG retrieval
	var ragContext string
	var sources []RetrievalSource
	if p.retriever != nil {
		results, meta, err := p.retriever.Retrieve(ctx, projectID, question, 10)
		if err != nil {
			slog.Warn("RAG retrieval failed", "error", err)
		} else if len(results) > 0 {
			if meta != nil {
				if meta.VectorHits > 0 {
					pipelineSteps = append(pipelineSteps, PipelineStep{
						Name: "向量语义检索", Channel: "vector",
						HitCount: meta.VectorHits, DurationMs: meta.VectorMs,
					})
				}
				if meta.KeywordHits > 0 {
					pipelineSteps = append(pipelineSteps, PipelineStep{
						Name: "全文关键词检索", Channel: "keyword",
						HitCount: meta.KeywordHits, DurationMs: meta.KeywordMs,
					})
				}
				if meta.GraphHits > 0 {
					pipelineSteps = append(pipelineSteps, PipelineStep{
						Name: "图谱邻居扩展", Channel: "graph",
						HitCount: meta.GraphHits, DurationMs: meta.GraphMs,
					})
				}
				pipelineSteps = append(pipelineSteps, PipelineStep{
					Name: "三路 RRF 融合", Channel: "rerank",
					HitCount: meta.FusedTotal, DurationMs: meta.FusionMs,
				})
			}
			if p.assembler != nil {
				assembled, aErr := p.assembler.Assemble(ctx, projectID, results, "")
				if aErr == nil {
					ragContext = assembled
				}
			}
			for _, r := range results {
				sources = append(sources, RetrievalSource{
					Name: r.Name, QualifiedName: r.QualifiedName,
					EntityType: r.EntityType, File: r.File,
					StartLine: r.StartLine, EndLine: r.EndLine,
					Score: r.Score, Source: r.Source,
				})
			}
		}
	}

	// Step 2: ReAct loop
	toolInfos := p.executor.ListToolInfos()
	systemPrompt := buildQAAgentSystemPrompt(toolInfos, ragContext, AgentQAMaxSteps)

	var stepHistory []qaStepRecord
	var qaSteps []QAStepInfo

	for round := 0; round < AgentQAMaxSteps; round++ {
		userPrompt := buildQAPlannerUserPrompt(projectID, question, stepHistory, round, AgentQAMaxSteps)

		planResult, err := p.llmProvider.Complete(ctx, generation.CompletionRequest{
			Model:        p.llmModel,
			SystemPrompt: systemPrompt,
			UserPrompt:   userPrompt,
			History:      history,
		})
		if err != nil {
			slog.Error("QA planner LLM call failed", "error", err)
			break
		}

		action, err := parseQAPlannerResponse(planResult.Content)
		if err != nil {
			slog.Warn("QA planner response parse failed", "error", err)
			break
		}

		if action.Done {
			eventCb(QAEvent{Type: "thinking", Data: map[string]string{
				"reasoning": action.Reasoning, "status": "done",
			}})
			break
		}

		eventCb(QAEvent{Type: "thinking", Data: map[string]string{
			"reasoning": action.Reasoning, "tool": action.ToolName,
		}})
		eventCb(QAEvent{Type: "tool_start", Data: map[string]string{
			"tool_name": action.ToolName, "reasoning": action.Reasoning,
		}})

		toolStart := time.Now()
		argsJSON := injectProjectID(string(action.ToolArgs), projectID)
		output, execErr := p.executor.Execute(ctx, action.ToolName, argsJSON)
		toolDuration := time.Since(toolStart).Milliseconds()

		step := QAStepInfo{ToolName: action.ToolName, Reasoning: action.Reasoning, DurationMs: toolDuration}
		record := qaStepRecord{Number: round + 1, ToolName: action.ToolName}

		if execErr != nil {
			step.Status = "failed"
			step.Error = execErr.Error()
			record.Status = "failed"
			record.Error = execErr.Error()
		} else {
			step.Status = "success"
			if len(output) > 3000 {
				step.Output = output[:2500] + "\n...(已截断)...\n" + output[len(output)-400:]
			} else {
				step.Output = output
			}
			record.Status = "success"
			record.Output = output
		}

		qaSteps = append(qaSteps, step)
		stepHistory = append(stepHistory, record)
		eventCb(QAEvent{Type: "tool_result", Data: step})

		pipelineSteps = append(pipelineSteps, PipelineStep{
			Name: fmt.Sprintf("工具: %s", action.ToolName), Channel: "tool",
			DurationMs: toolDuration, Detail: action.Reasoning,
		})
	}

	// Step 3: Stream synthesis
	eventCb(QAEvent{Type: "answering", Data: nil})

	synthStart := time.Now()
	answer, err := p.synthesizeAnswerStream(ctx, question, stepHistory, ragContext, history, tokenCb)
	if err != nil {
		return nil, fmt.Errorf("synthesis failed: %w", err)
	}
	pipelineSteps = append(pipelineSteps, PipelineStep{
		Name: "LLM 综合推理", Channel: "llm",
		DurationMs: time.Since(synthStart).Milliseconds(),
	})

	return &AgentQAResult{
		Answer: answer, Steps: qaSteps, Sources: sources,
		Pipeline: PipelineMetadata{
			Steps: pipelineSteps, TotalMs: time.Since(pipelineStart).Milliseconds(),
		},
	}, nil
}

// --- Internal helpers ---

type qaStepRecord struct {
	Number   int
	ToolName string
	Status   string
	Output   string
	Error    string
}

func (p *AgentQAPipeline) synthesizeAnswer(ctx context.Context, question string, steps []qaStepRecord, ragContext string, history []generation.Message) (string, error) {
	systemPrompt := buildQASynthesisSystemPrompt()
	userPrompt := buildQASynthesisUserPrompt(question, steps, ragContext)

	result, err := p.llmProvider.Complete(ctx, generation.CompletionRequest{
		Model:        p.llmModel,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
		History:      history,
	})
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(result.Content), nil
}

func (p *AgentQAPipeline) synthesizeAnswerStream(ctx context.Context, question string, steps []qaStepRecord, ragContext string, history []generation.Message, tokenCb generation.StreamCallback) (string, error) {
	streamProvider, ok := p.llmProvider.(generation.StreamingProvider)
	if !ok {
		// Fallback to non-streaming
		return p.synthesizeAnswer(ctx, question, steps, ragContext, history)
	}

	systemPrompt := buildQASynthesisSystemPrompt()
	userPrompt := buildQASynthesisUserPrompt(question, steps, ragContext)

	var fullContent strings.Builder
	err := streamProvider.CompleteStream(ctx, generation.CompletionRequest{
		Model:        p.llmModel,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
		History:      history,
	}, func(content string, done bool) {
		fullContent.WriteString(content)
		if tokenCb != nil {
			tokenCb(content, done)
		}
	})
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(fullContent.String()), nil
}

// buildQAAgentSystemPrompt creates the system prompt for the QA ReAct planner.
func buildQAAgentSystemPrompt(tools []agent.ToolInfo, ragContext string, maxSteps int) string {
	var sb strings.Builder

	sb.WriteString(`你是 Code Scalpel 的智能代码问答助手。你可以自主使用多种分析工具来回答用户关于代码结构、架构、调用关系等问题。

## 工作方式

你采用 ReAct（推理+行动）模式工作：
1. 分析用户问题，思考需要什么信息
2. 选择最合适的工具获取数据
3. 查看工具返回的结果
4. 决定是否需要更多信息，或者已经可以回答
5. 循环直到收集够信息

## 可用工具

`)
	for _, t := range tools {
		sb.WriteString(fmt.Sprintf("### %s\n%s\n", t.Name, t.Description))
		sb.WriteString("参数：")
		for i, a := range t.Args {
			if i > 0 {
				sb.WriteString("，")
			}
			req := "可选"
			if a.Required {
				req = "必填"
			}
			sb.WriteString(fmt.Sprintf("%s(%s, %s, %s)", a.Name, a.Type, req, a.Description))
		}
		sb.WriteString("\n")
		if t.Example != "" {
			sb.WriteString(fmt.Sprintf("示例：%s\n", t.Example))
		}
		sb.WriteString("\n")
	}

	sb.WriteString(`## 返回格式

你必须返回严格的 JSON（不要用 markdown code block 包裹）：

选择工具时：
{"done": false, "tool_name": "工具名", "tool_args": {"project_id": "...", "其他参数": "..."}, "reasoning": "选择这个工具的理由"}

收集够信息时：
{"done": true, "reasoning": "已收集到足够信息来回答用户的问题"}

## 思考策略

- 优先使用信息密度高的工具（list_packages、get_call_hotspots）来快速建立全局理解
- 需要了解实体含义时，使用 get_entity_detail 获取详情，或 get_source_code 查看源码
- 需要了解关系时，使用 get_callers/get_callees/get_implementations 等工具
- 需要精确查找时，先用 search_entities 搜索，再用结果中的 ID 做进一步分析
- 需要自定义查询时，使用 execute_cypher 执行 Cypher 查询
- 不要重复调用已成功的相同工具（除非参数不同）
- 失败时分析原因并选择替代方案

`)

	sb.WriteString(fmt.Sprintf("## 限制\n\n最多执行 %d 步工具调用。请高效利用每一步。\n\n", maxSteps))

	if ragContext != "" {
		sb.WriteString("## 语义检索预加载上下文\n\n以下是通过向量检索预先获取的相关代码片段，你可以直接使用这些信息，无需重复检索：\n\n")
		// Truncate to keep prompt size reasonable
		if len(ragContext) > 6000 {
			sb.WriteString(ragContext[:6000])
			sb.WriteString("\n...(上下文已截断)\n")
		} else {
			sb.WriteString(ragContext)
		}
		sb.WriteString("\n")
	}

	return sb.String()
}

// buildQAPlannerUserPrompt builds the user prompt for each planning round.
func buildQAPlannerUserPrompt(projectID, question string, history []qaStepRecord, round, maxSteps int) string {
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("用户问题：%s\n\n项目 ID：%s\n\n", question, projectID))

	if len(history) > 0 {
		sb.WriteString("已执行的步骤：\n")
		for _, step := range history {
			sb.WriteString(fmt.Sprintf("\n--- 步骤 %d ---\n", step.Number))
			sb.WriteString(fmt.Sprintf("工具：%s\n", step.ToolName))
			sb.WriteString(fmt.Sprintf("状态：%s\n", step.Status))
			if step.Output != "" {
				output := step.Output
				if len(output) > 4000 {
					output = output[:3000] + "\n...(中间部分已截断)...\n" + output[len(output)-800:]
				}
				sb.WriteString(fmt.Sprintf("结果：%s\n", output))
			}
			if step.Error != "" {
				sb.WriteString(fmt.Sprintf("错误：%s\n", step.Error))
			}
		}
		sb.WriteString(fmt.Sprintf("\n已执行 %d/%d 步。请决定下一步操作。\n", round, maxSteps))
	} else {
		sb.WriteString("尚未执行任何步骤。请决定第一步操作。\n")
	}

	return sb.String()
}

// buildQASynthesisSystemPrompt creates the system prompt for the final answer synthesis.
func buildQASynthesisSystemPrompt() string {
	return `你是一个高级代码分析师和技术顾问。请基于收集到的分析数据，对用户的问题给出深度、有洞察力的回答。

## 回答要求

1. **深度分析**：不要只罗列数据。解释每个实体的含义、设计意图、职责划分。
2. **结构化输出**：使用 Markdown 格式（标题、列表、代码块、表格），让回答层次清晰。
3. **代码洞察**：分析设计模式、接口契约、关键方法的作用、模块间的协作关系。
4. **关联分析**：指出实体之间的依赖、继承/实现关系、调用链路。
5. **实用价值**：给出架构建议、潜在问题提示、最佳实践参考。
6. **引用来源**：引用文件路径和行号，方便用户定位代码。

## 风格

- 像资深技术顾问一样回答，有深度但不啰嗦
- 中文回答，技术术语保留英文
- 直接给出分析结论，不要说"根据工具返回的数据"这种废话
- 如果数据不足以完整回答，明确指出并给出建议`
}

// buildQASynthesisUserPrompt builds the user prompt for the synthesis LLM call.
func buildQASynthesisUserPrompt(question string, steps []qaStepRecord, ragContext string) string {
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("## 用户问题\n\n%s\n\n", question))

	if len(steps) > 0 {
		sb.WriteString("## 收集到的分析数据\n\n")
		for _, step := range steps {
			if step.Status != "success" {
				continue
			}
			sb.WriteString(fmt.Sprintf("### %s（步骤 %d）\n", step.ToolName, step.Number))
			output := step.Output
			if len(output) > 8000 {
				output = output[:6000] + "\n...(中间部分已截断)...\n" + output[len(output)-1500:]
			}
			sb.WriteString(output)
			sb.WriteString("\n\n")
		}
	}

	if ragContext != "" {
		sb.WriteString("## 语义检索到的代码上下文\n\n")
		if len(ragContext) > 6000 {
			sb.WriteString(ragContext[:6000])
			sb.WriteString("\n...(已截断)\n")
		} else {
			sb.WriteString(ragContext)
		}
		sb.WriteString("\n\n")
	}

	sb.WriteString("请基于以上数据，对用户的问题给出深度综合分析回答。")
	return sb.String()
}

// parseQAPlannerResponse extracts the planned action from LLM response.
func parseQAPlannerResponse(content string) (*qaPlanAction, error) {
	cleaned := strings.TrimSpace(content)
	if idx := strings.Index(cleaned, "{"); idx >= 0 {
		if end := strings.LastIndex(cleaned, "}"); end > idx {
			cleaned = cleaned[idx : end+1]
		}
	}

	var action qaPlanAction
	if err := json.Unmarshal([]byte(cleaned), &action); err != nil {
		return nil, fmt.Errorf("parse planner response: %w (raw: %s)", err, truncateStr(content, 500))
	}

	// Handle legacy format: if ToolArgs is a JSON string (quoted), unwrap it
	if len(action.ToolArgs) > 0 && action.ToolArgs[0] == '"' {
		var s string
		if err := json.Unmarshal(action.ToolArgs, &s); err == nil {
			action.ToolArgs = json.RawMessage(s)
		}
	}

	return &action, nil
}

type qaPlanAction struct {
	Done      bool            `json:"done"`
	ToolName  string          `json:"tool_name,omitempty"`
	ToolArgs  json.RawMessage `json:"tool_args,omitempty"`
	Reasoning string          `json:"reasoning"`
}

// injectProjectID ensures project_id is present in the tool args JSON.
func injectProjectID(argsJSON, projectID string) string {
	if argsJSON == "" || argsJSON == "null" {
		return fmt.Sprintf(`{"project_id":"%s"}`, projectID)
	}

	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return fmt.Sprintf(`{"project_id":"%s"}`, projectID)
	}

	if _, ok := args["project_id"]; !ok {
		args["project_id"] = projectID
	}

	result, err := json.Marshal(args)
	if err != nil {
		return argsJSON
	}
	return string(result)
}

func truncateStr(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}
