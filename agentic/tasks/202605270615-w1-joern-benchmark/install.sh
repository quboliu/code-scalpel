#!/usr/bin/env bash
set -euo pipefail

TASK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="${TASK_DIR}/joern-install"
DOWNLOAD_DIR="${INSTALL_DIR}/downloads"
METRICS_DIR="${TASK_DIR}/metrics"
LOG_DIR="${TASK_DIR}/logs"

JOERN_VERSION="v4.0.548"
JOERN_URL="https://github.com/joernio/joern/releases/download/${JOERN_VERSION}/joern-cli.zip"

JDK_VERSION="jdk-21.0.11+10"

case "$(uname -m)" in
  aarch64|arm64)
    JDK_URL="https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.11%2B10/OpenJDK21U-jdk_aarch64_linux_hotspot_21.0.11_10.tar.gz"
    JDK_SHA256="8d498ec88e1c1989fab95c6784240ab92d011e29c54d20a3f9c324b13476f9ad"
    ;;
  x86_64|amd64)
    JDK_URL="https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.11%2B10/OpenJDK21U-jdk_x64_linux_hotspot_21.0.11_10.tar.gz"
    JDK_SHA256="4b2220e232a97997b436ca6ab15cbf70171ecff52958a46159dfa5a8c44ca4de"
    ;;
  *)
    echo "unsupported architecture: $(uname -m)" >&2
    exit 1
    ;;
esac

mkdir -p "${DOWNLOAD_DIR}" "${METRICS_DIR}" "${LOG_DIR}"

start_ns="$(date +%s%N)"

JDK_DIR="${INSTALL_DIR}/${JDK_VERSION}"
JDK_TARBALL="${DOWNLOAD_DIR}/$(basename "${JDK_URL}")"

if [[ ! -x "${JDK_DIR}/bin/java" ]]; then
  mkdir -p "${JDK_DIR}"
  if [[ ! -f "${JDK_TARBALL}" ]]; then
    curl -L "${JDK_URL}" -o "${JDK_TARBALL}"
  fi
  echo "${JDK_SHA256}  ${JDK_TARBALL}" | sha256sum -c -
  tar -xzf "${JDK_TARBALL}" -C "${JDK_DIR}" --strip-components=1
fi

export JAVA_HOME="${JDK_DIR}"
export PATH="${JAVA_HOME}/bin:${PATH}"

JOERN_ZIP="${DOWNLOAD_DIR}/joern-cli-${JOERN_VERSION}.zip"
JOERN_DIR="${INSTALL_DIR}/joern-cli"

if [[ ! -x "${JOERN_DIR}/joern" ]]; then
  rm -rf "${JOERN_DIR}"
  if [[ ! -f "${JOERN_ZIP}" ]]; then
    curl -L "${JOERN_URL}" -o "${JOERN_ZIP}"
  fi
  unzip -q "${JOERN_ZIP}" -d "${INSTALL_DIR}"
fi

java -version >"${LOG_DIR}/java-version.txt" 2>&1

startup_start_ns="$(date +%s%N)"
"${JOERN_DIR}/joern" --help >"${LOG_DIR}/joern-help.txt" 2>&1
startup_end_ns="$(date +%s%N)"

end_ns="$(date +%s%N)"

install_seconds="$(awk -v s="${start_ns}" -v e="${end_ns}" 'BEGIN { printf "%.3f", (e - s) / 1000000000 }')"
startup_seconds="$(awk -v s="${startup_start_ns}" -v e="${startup_end_ns}" 'BEGIN { printf "%.3f", (e - s) / 1000000000 }')"

{
  echo "JOERN_VERSION=${JOERN_VERSION}"
  echo "JOERN_URL=${JOERN_URL}"
  echo "JDK_VERSION=${JDK_VERSION}"
  echo "JDK_URL=${JDK_URL}"
  echo "INSTALL_SECONDS=${install_seconds}"
  echo "JOERN_HELP_STARTUP_SECONDS=${startup_seconds}"
  echo "JAVA_HOME=${JAVA_HOME}"
  echo "JOERN_DIR=${JOERN_DIR}"
} >"${METRICS_DIR}/install.env"

cat "${METRICS_DIR}/install.env"
