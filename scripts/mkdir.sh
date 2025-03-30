# 定义要创建的目录列表
directories=(
  "/Users/quboliu/JieziSpace/code-scalpel/cmd/scalpel"
  "/Users/quboliu/JieziSpace/code-scalpel/internal/analyzer/go"
  "/Users/quboliu/JieziSpace/code-scalpel/internal/analyzer/c"
  "/Users/quboliu/JieziSpace/code-scalpel/internal/printer"
  "/Users/quboliu/JieziSpace/code-scalpel/pkg/models"
  "/Users/quboliu/JieziSpace/code-scalpel/pkg/utils"
  "/Users/quboliu/JieziSpace/code-scalpel/examples"
  "/Users/quboliu/JieziSpace/code-scalpel/bin"
  "/Users/quboliu/JieziSpace/code-scalpel/build"
  "/Users/quboliu/JieziSpace/code-scalpel/dist"
  "/Users/quboliu/JieziSpace/code-scalpel/tmp"
  "/Users/quboliu/JieziSpace/code-scalpel/logs"
  "/Users/quboliu/JieziSpace/code-scalpel/data/cache"
  "/Users/quboliu/JieziSpace/code-scalpel/data/output"
  "/Users/quboliu/JieziSpace/code-scalpel/data/samples"
  "/Users/quboliu/JieziSpace/code-scalpel/scripts"
)

# 遍历目录列表并创建不存在的目录
for dir in "${directories[@]}"; do
  if [ ! -d "$dir" ]; then
    mkdir -p "$dir"
    echo "创建目录: $dir"
  else
    echo "目录已存在，跳过: $dir"
  fi
done

echo "目录结构检查完成！"