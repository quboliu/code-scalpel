package bootstrap

import (
	"embed"
)

// task 202605192312 (M7): templates 系统已物理下线。本文件仅保留新文档系统
// （documents / doc-collections）仍依赖的内置 markdown 内容与元数据：
//   - markdownFS / markdownExamplesFS 是 MigrateMarkdownTemplatesToCollections 的 embed 源
//   - DocTemplateRegistry 提供内置文档的显示名与标签
//   - ReadDocFrameworkFile 被 BackfillDocumentFrameworks 调用

//go:embed templates/markdown/*.md
var markdownFS embed.FS

//go:embed templates/markdown_examples/*.md
var markdownExamplesFS embed.FS

// DocTemplateMeta holds display metadata for a built-in document.
type DocTemplateMeta struct {
	Name    string
	Summary string
	Tags    []string
}

// DocTemplateRegistry maps filename (without extension) to display metadata.
var DocTemplateRegistry = map[string]DocTemplateMeta{
	"transformer-paper-roadmap": {
		Name:    "Transformer 架构深入学习：论文阅读路线图",
		Summary: "系统化的 Transformer 论文阅读路径，从奠基工作到前沿研究",
		Tags:    []string{"AI", "Transformer", "论文路线图"},
	},
	"bert-gpt-transformer-comparison": {
		Name:    "BERT 和 GPT 架构对比及与 Transformer 的关系",
		Summary: "BERT 与 GPT 的架构差异、训练方式对比，以及与 Transformer 的继承关系",
		Tags:    []string{"AI", "BERT", "GPT", "Transformer"},
	},
	"distributed-systems-core": {
		Name:    "分布式系统核心问题",
		Summary: "一致性、容错、分区三大核心问题的定义、解决方案与工程权衡",
		Tags:    []string{"分布式系统", "CAP", "共识"},
	},
	"cloud-native-database": {
		Name:    "云原生数据库基本架构和要解决的问题",
		Summary: "存算分离、弹性扩缩容、全球部署等云原生数据库核心架构与问题",
		Tags:    []string{"数据库", "云原生", "存算分离"},
	},
	"pg-mysql-locks": {
		Name:    "PostgreSQL 和 MySQL 的锁分别介绍和对比",
		Summary: "PG 与 MySQL 的锁类型、MVCC 实现、死锁检测机制的深度对比",
		Tags:    []string{"PostgreSQL", "MySQL", "锁", "并发控制"},
	},
	"pg-mysql-indexes": {
		Name:    "PostgreSQL 和 MySQL 的索引分别介绍和对比",
		Summary: "PG 的 B-Tree/GIN/BRIN 等丰富索引类型 vs MySQL 聚簇索引体系的对比",
		Tags:    []string{"PostgreSQL", "MySQL", "索引"},
	},
	"pg-mysql-logging": {
		Name:    "PostgreSQL 和 MySQL 的日志系统分别介绍和对比",
		Summary: "PG 的统一 WAL vs MySQL 的 Redo/Undo/Binlog 多层日志体系对比",
		Tags:    []string{"PostgreSQL", "MySQL", "WAL", "日志"},
	},
	"io-uring-epoll": {
		Name:    "io_uring 和 epoll 的分别介绍和深度对比",
		Summary: "Linux 高性能 I/O 的两种范式：事件驱动 epoll vs 异步完成 io_uring",
		Tags:    []string{"Linux", "io_uring", "epoll", "系统编程"},
	},
	"http-comparison": {
		Name:    "HTTP/1.1, HTTP/2, HTTP/3 的分别介绍和深度对比",
		Summary: "HTTP 三代协议的核心特性、性能对比与迁移部署建议",
		Tags:    []string{"HTTP", "QUIC", "网络协议"},
	},
	"raft-vr-comparison": {
		Name:    "Raft 和 Viewstamped Replication 的分别介绍和深度对比",
		Summary: "两种等价共识协议的设计哲学、协议流程与工程实现对比",
		Tags:    []string{"分布式系统", "Raft", "VR", "共识"},
	},
}

// ReadDocFrameworkFile reads the embedded framework markdown for the given registry key.
func ReadDocFrameworkFile(baseName string) ([]byte, error) {
	return markdownFS.ReadFile("templates/markdown/" + baseName + ".md")
}
