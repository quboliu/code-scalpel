#!/usr/bin/env python3
"""Prepare persistent VM settings without displaying secret values."""
import argparse
import ipaddress
import os
from pathlib import Path
import secrets


def write_private(path: Path, content: str) -> None:
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(descriptor, 'w') as handle:
        handle.write(content)
    path.chmod(0o600)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--public-host', required=True)
    parser.add_argument('--key-file', type=Path, required=True)
    parser.add_argument('--model', default='deepseek-flash')
    args = parser.parse_args()
    ipaddress.ip_address(args.public_host)
    build_root = Path(os.environ.get('CS_BUILD_ROOT', str(Path.home() / 'BUILD'))).resolve()
    project = build_root / 'projs' / 'code-scalpel'
    secret_dir = project / 'secrets'
    secret_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    secret_dir.chmod(0o700)
    key_file = args.key_file.resolve()
    if not key_file.is_relative_to(secret_dir):
        raise SystemExit('The key file must be inside the restricted project BUILD secrets directory.')
    key = key_file.read_text().strip()
    if len(key) < 16 or any(character.isspace() for character in key):
        raise SystemExit('The API key file has an invalid format; its contents are withheld.')
    env_file = secret_dir / 'vm.env'
    values = {}
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            if line and not line.startswith('#'):
                name, value = line.split('=', 1)
                values[name] = value
    for name in ('CS_DB_PASSWORD', 'CS_NEO4J_PASSWORD', 'CS_MINIO_PASSWORD',
                 'CS_ADMIN_PASSWORD', 'JWT_SECRET', 'HOCUSPOCUS_JWT_SECRET', 'INTERNAL_TOKEN'):
        values.setdefault(name, secrets.token_hex(24))
    values.update({
        'CS_MINIO_USER': 'scalpel',
        'CS_PUBLIC_HOST': args.public_host,
        'CS_PUBLIC_ORIGIN': f'http://{args.public_host}:8000',
        'MINIO_PUBLIC_ENDPOINT': f'http://{args.public_host}:9000',
        'GENERATION_DEFAULT_PROVIDER': 'deepseek',
        'GENERATION_DEFAULT_MODEL': args.model,
        'DEEPSEEK_BASE_URL': 'https://api.deepseek.com',
        'DEEPSEEK_API_KEY': key,
        'DEEPSEEK_TIMEOUT': '300s',
        'DEEPSEEK_MAX_TOKENS': '8192',
        'DEEPSEEK_TEMPERATURE': '0.2',
        'EMBEDDING_PROVIDER': 'openai',
        'EMBEDDING_MODEL': 'bge-m3',
        'EMBEDDING_BASE_URL': 'http://embeddings:11434/v1',
        'EMBEDDING_API_KEY': 'local-embedding-service',
        'EMBEDDING_DIMENSIONS': '1024',
        'ADMIN_EMAILS': 'admin@codescalpel.local',
        'CS_PARADIGM_BACKFILL_DISABLED': 'true',
        'CS_PARADIGM_CODESET_BACKFILL_DISABLED': 'true',
    })
    if any('\n' in value or '\r' in value for value in values.values()):
        raise SystemExit('Multiline deployment values are not supported; values are withheld.')
    write_private(env_file, ''.join(f'{name}={value}\n' for name, value in sorted(values.items())))
    config_dir = project / 'config'
    config_dir.mkdir(parents=True, exist_ok=True)
    (config_dir / 'Caddyfile.vm').write_text('''{
    auto_https off
}
:8000 {
    encode zstd gzip
    @backend path /api/v1/* /health /ready
    handle @backend {
        reverse_proxy server:8080
    }
    @collab path /collab /collab/*
    handle @collab {
        reverse_proxy hocuspocus:1234
    }
    handle {
        reverse_proxy frontend:3000
    }
}
''')
    for relative in ('runtime/main/ollama', 'fixtures/seed-assets', 'cache/joern', 'cache/go-analysis/modules', 'cache/go-analysis/build', 'tmp'):
        (project / relative).mkdir(parents=True, exist_ok=True)
    write_private(secret_dir / 'access.txt',
                  f'URL: {values["CS_PUBLIC_ORIGIN"]}\n'
                  'Email: admin@codescalpel.local\n'
                  f'Password: {values["CS_ADMIN_PASSWORD"]}\n')
    print('VM environment prepared. Secret values were withheld.')


if __name__ == '__main__':
    main()
