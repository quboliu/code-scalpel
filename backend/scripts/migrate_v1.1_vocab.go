package main

import (
	"bufio"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"regexp"
	"sort"
	"strings"
	"time"

	driverneo4j "github.com/neo4j/neo4j-go-driver/v5/neo4j"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/ircontract"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type relationCount struct {
	Type  string
	Count int64
}

var legacyRelationNames = map[string]string{
	"CFG_TRUE_BRANCH":  "CFG_TRUE",
	"CFG_FALSE_BRANCH": "CFG_FALSE",
}

type readTransactor interface {
	ExecuteRead(ctx context.Context, work func(tx driverneo4j.ManagedTransaction) (any, error)) (any, error)
}

type writeTransactor interface {
	ExecuteWrite(ctx context.Context, work func(tx driverneo4j.ManagedTransaction) (any, error)) (any, error)
}

type transactor interface {
	readTransactor
	writeTransactor
}

const defaultReportFile = "migrate_v1.1_report.jsonl"
const rewriteBatchSize = 5000

var (
	dryRun     = flag.Bool("dry-run", true, "仅扫描并输出报告")
	projectID  = flag.String("project-id", "", "指定单项目扫描/重写")
	rewrite    = flag.String("rewrite", "", "执行模式下的重写映射，格式：OLD=NEW,OLD2=NEW2")
	assumeYes  = flag.Bool("yes", false, "跳过确认提示直接执行（已知风险）")
	reportFile = flag.String("report-file", defaultReportFile, "执行迁移后每批 JSON-Lines 报告文件")
)

func main() {
	os.Exit(run())
}

func run() int {
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "读取配置失败: %v\n", err)
		return 1
	}

	client, err := neo4j.NewClient(cfg.Neo4j)
	if err != nil {
		fmt.Fprintf(os.Stderr, "创建 Neo4j 客户端失败: %v\n", err)
		return 1
	}
	defer func() {
		if err := client.Close(context.Background()); err != nil {
			slog.Warn("关闭 Neo4j 客户端失败", "error", err)
		}
	}()

	ctx := context.Background()
	relationTypes, err := scanRelationTypes(ctx, client, *projectID)
	if err != nil {
		fmt.Fprintf(os.Stderr, "扫描关系类型失败: %v\n", err)
		return 1
	}

	whiteList := buildWhiteList()
	unknown := filterUnknownRelations(relationTypes, whiteList)

	printReport(os.Stdout, relationTypes, unknown, *projectID)

	if *dryRun {
		return 0
	}

	rewriteMap, err := parseRewriteMap(*rewrite)
	if err != nil {
		fmt.Fprintf(os.Stderr, "解析重写映射失败: %v\n", err)
		return 1
	}
	if len(rewriteMap) == 0 {
		fmt.Fprintln(os.Stderr, "执行模式必须提供 --rewrite，例如 --rewrite CFG_TRUE_BRANCH=CFG_TRUE")
		return 1
	}

	if err := validateRewriteMap(rewriteMap); err != nil {
		fmt.Fprintf(os.Stderr, "重写映射非法: %v\n", err)
		return 1
	}

	if total, err := executeRewrite(ctx, client, *projectID, rewriteMap); err != nil {
		fmt.Fprintf(os.Stderr, "执行重写失败: %v\n", err)
		fmt.Fprintf(os.Stderr, "To roll back already-migrated relations, re-run with reversed mapping:\n")
		fmt.Fprintf(os.Stderr, "  --rewrite %s\n", reverseRewriteSuggestion(rewriteMap))
		return 1
	} else {
		fmt.Printf("\n执行完成，已重写关系数：%d\n", total)
	}
	return 0
}

func printReport(w io.Writer, relationTypes []relationCount, unknown []relationCount, projectID string) {
	bw := bufio.NewWriter(w)
	defer func() { _ = bw.Flush() }()

	fmt.Fprintf(bw, "# Vocab 关系类型扫描报告\n")
	fmt.Fprintf(bw, "- 生成时间：%s\n", time.Now().Format(time.RFC3339))
	if projectID == "" {
		fmt.Fprintln(bw, "- 项目过滤：全部项目")
	} else {
		fmt.Fprintf(bw, "- 项目过滤：%s\n", projectID)
	}

	sort.SliceStable(relationTypes, func(i, j int) bool {
		if relationTypes[i].Count == relationTypes[j].Count {
			return relationTypes[i].Type < relationTypes[j].Type
		}
		return relationTypes[i].Count > relationTypes[j].Count
	})

	fmt.Fprintf(bw, "\n## 当前关系类型统计\n")
	fmt.Fprintln(bw, "| 类型 | 数量 |")
	fmt.Fprintln(bw, "| --- | --- |")
	for _, item := range relationTypes {
		fmt.Fprintf(bw, "| %s | %d |\n", item.Type, item.Count)
	}

	if len(unknown) == 0 {
		fmt.Fprintln(bw, "\n无非白名单关系类型。")
		return
	}

	sort.SliceStable(unknown, func(i, j int) bool {
		if unknown[i].Count == unknown[j].Count {
			return unknown[i].Type < unknown[j].Type
		}
		return unknown[i].Count > unknown[j].Count
	})

	fmt.Fprintf(bw, "\n## 非白名单关系类型（待 ADR 决定）\n")
	fmt.Fprintln(bw, "| 类型 | 数量 |")
	fmt.Fprintln(bw, "| --- | --- |")
	for _, item := range unknown {
		fmt.Fprintf(bw, "| %s | %d |\n", item.Type, item.Count)
	}

	fmt.Fprintln(bw, "\n## 兼容映射候选（ADR 参考）")
	fmt.Fprintln(bw, "| 旧关系 | 新关系 |")
	fmt.Fprintln(bw, "| --- | --- |")
	for oldName, newName := range legacyRelationNames {
		fmt.Fprintf(bw, "| %s | %s |\n", oldName, newName)
	}
}

func buildWhiteList() map[string]struct{} {
	whiteList := make(map[string]struct{}, len(irv1.EdgeType_name)*2)
	for raw, enumName := range irv1.EdgeType_name {
		if enumName == "" || enumName == "EDGE_TYPE_UNSPECIFIED" {
			continue
		}
		enumTrimmed := strings.TrimPrefix(enumName, "EDGE_TYPE_")
		whiteList[enumTrimmed] = struct{}{}
		whiteList[ircontract.RelationName(irv1.EdgeType(raw))] = struct{}{}
	}
	for oldName, newName := range legacyRelationNames {
		whiteList[oldName] = struct{}{}
		whiteList[newName] = struct{}{}
	}
	return whiteList
}

func filterUnknownRelations(values []relationCount, whiteList map[string]struct{}) []relationCount {
	unknown := make([]relationCount, 0, len(values))
	for _, item := range values {
		if _, ok := whiteList[item.Type]; !ok {
			unknown = append(unknown, item)
		}
	}
	return unknown
}

func parseRewriteMap(raw string) (map[string]string, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}

	result := make(map[string]string)
	for _, item := range strings.Split(raw, ",") {
		part := strings.TrimSpace(item)
		if part == "" {
			continue
		}
		pair := strings.SplitN(part, "=", 2)
		if len(pair) != 2 {
			return nil, fmt.Errorf("非法映射项：%s", part)
		}
		from := strings.TrimSpace(pair[0])
		to := strings.TrimSpace(pair[1])
		if from == "" || to == "" {
			return nil, fmt.Errorf("非法映射项：%s", part)
		}
		result[from] = to
	}
	return result, nil
}

var relTypeName = regexp.MustCompile(`^[A-Z][A-Z0-9_]*$`)

func validateRewriteMap(mapping map[string]string) error {
	for from, to := range mapping {
		if !relTypeName.MatchString(from) || !relTypeName.MatchString(to) {
			return fmt.Errorf("非法关系名: %s->%s", from, to)
		}
	}
	return nil
}

type rewriteReport struct {
	Timestamp    string `json:"timestamp"`
	From         string `json:"from"`
	To           string `json:"to"`
	BatchUpdated int64  `json:"batch_updated"`
	RunningTotal int64  `json:"running_total"`
}

func preflightCheck(ctx context.Context, c readTransactor, projectID string, mapping map[string]string) error {
	if _, err := c.ExecuteRead(ctx, func(tx driverneo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, "RETURN 1 AS ok", nil)
		if err != nil {
			return nil, err
		}
		_, err = cursor.Single(ctx)
		return true, err
	}); err != nil {
		return fmt.Errorf("neo4j 健康检查失败: %w", err)
	}

	keys := make([]string, 0, len(mapping))
	for from := range mapping {
		keys = append(keys, from)
	}
	sort.Strings(keys)

	var totalEstimate int64
	fmt.Printf("pre-flight: relation impact estimate\n")
	for _, from := range keys {
		to := mapping[from]
		if err := validateRewriteMap(map[string]string{from: to}); err != nil {
			return err
		}
		count, err := estimateRelationCount(ctx, c, projectID, from)
		if err != nil {
			return fmt.Errorf("估算关系 %s 时失败: %w", from, err)
		}
		totalEstimate += count
		fmt.Printf("  %s -> %s: %d\n", from, to, count)
	}

	fmt.Printf("预估总迁移关系数：%d\n", totalEstimate)
	if *assumeYes {
		return nil
	}

	return promptYesNo("检测到迁移任务，是否继续执行？输入 yes/y 确认")
}

func promptYesNo(prompt string) error {
	fmt.Printf("%s [yes/no]: ", prompt)
	reader := bufio.NewReader(os.Stdin)
	line, err := reader.ReadString('\n')
	if err != nil {
		return fmt.Errorf("读取确认输入失败: %w", err)
	}
	resp := strings.ToLower(strings.TrimSpace(line))
	if resp != "yes" && resp != "y" {
		return fmt.Errorf("用户取消: %s", resp)
	}
	return nil
}

func estimateRelationCount(ctx context.Context, c readTransactor, projectID, relType string) (int64, error) {
	whereClause := ""
	params := make(map[string]any)
	if projectID != "" {
		whereClause = " WHERE source.project_id = $projectID AND target.project_id = $projectID"
		params["projectID"] = projectID
	}
	query := fmt.Sprintf(`
		MATCH (source)-[r:%s]->(target)%s
		RETURN count(r) AS total
	`, relType, whereClause)

	result, err := c.ExecuteRead(ctx, func(tx driverneo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		rawTotal, _ := record.Get("total")
		return asInt64(rawTotal), nil
	})
	if err != nil {
		return 0, err
	}
	return result.(int64), nil
}

func reverseRewriteSuggestion(mapping map[string]string) string {
	pairs := make([]string, 0, len(mapping))
	for from, to := range mapping {
		pairs = append(pairs, fmt.Sprintf("%s=%s", to, from))
	}
	sort.Strings(pairs)
	return strings.Join(pairs, ",")
}

func executeRewrite(ctx context.Context, c transactor, projectID string, mapping map[string]string) (int64, error) {
	if err := preflightCheck(ctx, c, projectID, mapping); err != nil {
		return 0, err
	}

	reportHandle, err := os.OpenFile(*reportFile, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return 0, fmt.Errorf("打开报告文件失败: %w", err)
	}
	reportWriter := bufio.NewWriter(reportHandle)
	defer func() {
		if err := reportWriter.Flush(); err != nil {
			slog.Warn("刷新报告文件失败", "error", err)
		}
		if err := reportHandle.Close(); err != nil {
			slog.Warn("关闭报告文件失败", "error", err)
		}
	}()

	keys := make([]string, 0, len(mapping))
	for from := range mapping {
		keys = append(keys, from)
	}
	sort.Strings(keys)

	var total int64
	for _, from := range keys {
		to := mapping[from]
		if from == to {
			continue
		}
		updated, err := rewriteRelation(ctx, c, reportWriter, projectID, from, to)
		if err != nil {
			return total, err
		}
		fmt.Printf("重写 %s -> %s，共 %d 条\n", from, to, updated)
		total += updated
	}
	return total, nil
}

func rewriteRelation(ctx context.Context, c writeTransactor, reportHandle io.Writer, projectID, fromType, toType string) (int64, error) {
	var total int64
	for {
		updated, err := rewriteOneBatch(ctx, c, projectID, fromType, toType, rewriteBatchSize)
		if err != nil {
			return total, err
		}
		if updated == 0 {
			break
		}
		total += updated
		if err := appendRewriteReport(reportHandle, fromType, toType, updated, total); err != nil {
			return total, err
		}
		slog.Info("migrate batch", "from", fromType, "to", toType, "batch_updated", updated, "total", total)
	}
	return total, nil
}

func rewriteOneBatch(ctx context.Context, c writeTransactor, projectID, fromType, toType string, batchSize int) (int64, error) {
	whereClause := ""
	if projectID != "" {
		whereClause = " WHERE source.project_id = $projectID AND target.project_id = $projectID"
	}
	params := map[string]any{
		"batchSize": batchSize,
	}
	if projectID != "" {
		params["projectID"] = projectID
	}

	query := fmt.Sprintf(`
		MATCH (source)-[r:%s]->(target)%s
		WITH source, r, target LIMIT $batchSize
		CREATE (source)-[next:%s]->(target)
		SET next = properties(r)
		DELETE r
		RETURN count(next) AS updated
	`, fromType, whereClause, toType)

	result, err := c.ExecuteWrite(ctx, func(tx driverneo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		rawUpdated, _ := record.Get("updated")
		return asInt64(rawUpdated), nil
	})
	if err != nil {
		return 0, err
	}
	return result.(int64), nil
}

func appendRewriteReport(reportHandle io.Writer, fromType, toType string, batchUpdated int64, runningTotal int64) error {
	record := rewriteReport{
		Timestamp:    time.Now().Format(time.RFC3339),
		From:         fromType,
		To:           toType,
		BatchUpdated: batchUpdated,
		RunningTotal: runningTotal,
	}
	payload, err := json.Marshal(record)
	if err != nil {
		return fmt.Errorf("序列化 report 失败: %w", err)
	}
	if _, err := fmt.Fprintf(reportHandle, "%s\n", payload); err != nil {
		return fmt.Errorf("写入 report 失败: %w", err)
	}
	return nil
}

func scanRelationTypes(ctx context.Context, c readTransactor, projectID string) ([]relationCount, error) {
	query := "MATCH ()-[r]->() RETURN type(r) AS rel_type, count(r) AS total"
	params := make(map[string]any)
	if projectID != "" {
		query = `
			MATCH (source:Entity {project_id: $projectID})-[r]->(target:Entity {project_id: $projectID})
			RETURN type(r) AS rel_type, count(r) AS total
		`
		params["projectID"] = projectID
	}

	result, err := c.ExecuteRead(ctx, func(tx driverneo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		relations := make([]relationCount, 0)
		for cursor.Next(ctx) {
			record := cursor.Record()
			rawType, ok := record.Get("rel_type")
			if !ok {
				continue
			}
			typeName, ok := rawType.(string)
			if !ok {
				continue
			}
			rawCount, _ := record.Get("total")
			count, _ := rawCount.(int64)
			if count == 0 {
				if c, ok := rawCount.(int); ok {
					count = int64(c)
				}
			}
			relations = append(relations, relationCount{Type: typeName, Count: count})
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}
		return relations, nil
	})
	if err != nil {
		return nil, err
	}
	return result.([]relationCount), nil
}

func asInt64(v any) int64 {
	switch val := v.(type) {
	case int64:
		return val
	case int:
		return int64(val)
	default:
		return 0
	}
}
