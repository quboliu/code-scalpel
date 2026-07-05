package worker

import (
	"archive/zip"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"
)

const zipRatioCheckMinBytes int64 = 10 * 1024 * 1024

var (
	errZipLimitExceeded     = errors.New("zip limit exceeded")
	errZipInvalidPath       = errors.New("zip entry path escapes destination")
	errZipEntryInconsistent = errors.New("zip entry data inconsistent with declared size")
)

// ZipLimits 汇总 worker 解压归档时的 fail-closed 上限。
type ZipLimits struct {
	MaxTotalBytes int64
	MaxFiles      int
	MaxFileBytes  int64
	MaxRatio      int64
}

// extractZip 解压 zip 到目标目录，并在任一安全上限触发时失败退出。
func extractZip(src, dest string, limits ZipLimits) error {
	r, err := zip.OpenReader(src)
	if err != nil {
		return fmt.Errorf("failed to open zip: %w", err)
	}
	defer r.Close()

	if len(r.File) > limits.MaxFiles {
		return fmt.Errorf("%w: archive has %d entries, limit %d", errZipLimitExceeded, len(r.File), limits.MaxFiles)
	}

	if err := os.MkdirAll(dest, 0755); err != nil {
		return fmt.Errorf("failed to create dest dir: %w", err)
	}

	var totalWritten int64
	for _, f := range r.File {
		fpath := filepath.Join(dest, f.Name)
		if !strings.HasPrefix(filepath.Clean(fpath), filepath.Clean(dest)+string(os.PathSeparator)) {
			return fmt.Errorf("%w: %s", errZipInvalidPath, f.Name)
		}

		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(fpath, f.Mode()); err != nil {
				return fmt.Errorf("failed to create dir %s: %w", fpath, err)
			}
			continue
		}

		if err := checkDeclaredZipEntry(f, limits); err != nil {
			return err
		}

		if err := os.MkdirAll(filepath.Dir(fpath), 0755); err != nil {
			return fmt.Errorf("failed to create parent dir for %s: %w", fpath, err)
		}

		written, err := extractFile(f, fpath, entryWriteLimits{
			MaxFileBytes:      limits.MaxFileBytes,
			RemainingTotal:    limits.MaxTotalBytes - totalWritten,
			MaxTotalBytes:     limits.MaxTotalBytes,
			LimitExceededName: f.Name,
		})
		if err != nil {
			return err
		}
		totalWritten += written
	}

	return nil
}

func checkDeclaredZipEntry(f *zip.File, limits ZipLimits) error {
	// Zip64 病态头守卫：uint64 转 int64 溢出为负会静默跳过下面两道声明预筛。
	if f.UncompressedSize64 > math.MaxInt64 {
		return fmt.Errorf("%w: entry %q declares %d bytes (zip64 overflow)", errZipLimitExceeded, f.Name, f.UncompressedSize64)
	}
	declaredSize := int64(f.UncompressedSize64)
	if declaredSize > limits.MaxFileBytes {
		return fmt.Errorf("%w: entry %q declares %d bytes, file limit %d bytes", errZipLimitExceeded, f.Name, declaredSize, limits.MaxFileBytes)
	}

	if declaredSize > zipRatioCheckMinBytes {
		compressedSize := max(f.CompressedSize64, 1)
		ratio := float64(f.UncompressedSize64) / float64(compressedSize)
		if ratio > float64(limits.MaxRatio) {
			return fmt.Errorf("%w: entry %q declares compression ratio %.2f, ratio limit %d", errZipLimitExceeded, f.Name, ratio, limits.MaxRatio)
		}
	}

	return nil
}

type entryWriteLimits struct {
	MaxFileBytes      int64
	RemainingTotal    int64
	MaxTotalBytes     int64
	LimitExceededName string
}

func extractFile(f *zip.File, dest string, limits entryWriteLimits) (int64, error) {
	rc, err := f.Open()
	if err != nil {
		return 0, fmt.Errorf("failed to open zip entry %s: %w", f.Name, err)
	}
	defer rc.Close()

	// 权限位收敛：mode 来自攻击者可控的归档条目，剥离 setuid/setgid/sticky。
	outFile, err := os.OpenFile(dest, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, f.Mode().Perm()&0o777)
	if err != nil {
		return 0, fmt.Errorf("failed to create file %s: %w", dest, err)
	}
	defer outFile.Close()

	actualLimit := min(limits.MaxFileBytes, limits.RemainingTotal)
	if actualLimit < 0 {
		actualLimit = 0
	}

	written, err := io.CopyN(outFile, rc, actualLimit+1)
	// 三态判定：① 实际写出超限 → 超限错误（声明值不可信，只认实际字节）；
	// ② 读到 ErrFormat → 条目数据与声明不符（撒谎头或损坏），Go zip reader
	//    会在声明边界截停，故它到不了 ①，必须单独成态、诚实上报；
	// ③ 其余读错误 → 普通解压失败。三态皆删除半成品。
	if written > actualLimit {
		removePartialFile(dest)
		return written, zipLimitExceededError(limits)
	}
	if err != nil && err != io.EOF {
		removePartialFile(dest)
		if errors.Is(err, zip.ErrFormat) {
			return written, fmt.Errorf("%w: entry %q", errZipEntryInconsistent, limits.LimitExceededName)
		}
		return written, fmt.Errorf("failed to extract file %s: %w", dest, err)
	}

	return written, nil
}

func zipLimitExceededError(limits entryWriteLimits) error {
	if limits.RemainingTotal <= limits.MaxFileBytes {
		return fmt.Errorf("%w: entry %q exceeds total uncompressed limit %d bytes", errZipLimitExceeded, limits.LimitExceededName, limits.MaxTotalBytes)
	}
	return fmt.Errorf("%w: entry %q exceeds file limit %d bytes", errZipLimitExceeded, limits.LimitExceededName, limits.MaxFileBytes)
}

func removePartialFile(path string) {
	_ = os.Remove(path)
}
