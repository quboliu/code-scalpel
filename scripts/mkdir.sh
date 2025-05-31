# 定义要创建的目录列表
directories=(
  "cmd/scalpel"
  "internal/analyzer/go"
  "internal/analyzer/c"
  "internal/printer"
  "pkg/models"
  "pkg/utils"
  "examples"
  "bin"
  "build"
  "dist"
  "tmp"
  "logs"
  "data/cache"
  "data/output"
  "data/samples"
  "scripts"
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