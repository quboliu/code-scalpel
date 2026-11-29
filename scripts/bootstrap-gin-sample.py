#!/usr/bin/env python3
"""Import and analyze the pinned Gin sample through the real deployment API."""
import argparse
import io
import json
import os
from pathlib import Path
import subprocess
import time
import tarfile
import tempfile
import urllib.error
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=Path('/workspace/samples/gin'))
    parser.add_argument('--timeout', type=int, default=1200)
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()
    project_build = Path(os.environ.get('CS_BUILD_ROOT', str(Path.home() / 'BUILD'))) / 'projs/code-scalpel'
    settings = dict(line.split('=', 1) for line in (project_build / 'secrets/vm.env').read_text().splitlines() if line and not line.startswith('#'))
    origin = settings['CS_PUBLIC_ORIGIN']
    base = origin + '/api/v1'
    token = None

    def request(path, payload=None, method=None, headers=None, raw=False):
        extra = dict(headers or {})
        if token:
            extra['Authorization'] = 'Bearer ' + token
        data = payload
        if isinstance(payload, dict):
            data = json.dumps(payload).encode()
            extra['Content-Type'] = 'application/json'
        req = urllib.request.Request(base + path, data=data, headers=extra, method=method)
        try:
            with urllib.request.urlopen(req, timeout=120) as response:
                body = response.read()
            return body if raw else json.loads(body)
        except urllib.error.HTTPError as error:
            raise RuntimeError(f'API request failed: {path} HTTP {error.code}; sensitive bodies withheld') from None

    auth = request('/auth/login', {'email': 'admin@codescalpel.local', 'password': settings.get('CS_DEMO_PASSWORD') or settings['CS_ADMIN_PASSWORD']})
    token = auth['token']
    auth_path = project_build / 'secrets/acceptance-auth.json'
    auth_path.write_text(json.dumps({'token': token, 'user': auth['user']}))
    auth_path.chmod(0o600)
    name = 'Gin v1.12.0'
    projects = request('/projects?page_size=100')['projects']
    project = next((item for item in projects if item['name'] == name), None)
    if project is None:
        project = request('/projects', {'name': name, 'description': 'Gin HTTP web framework, pinned to v1.12.0. A real Go analysis sample for Code Scalpel.', 'visibility': 'private', 'source_type': 'zip_upload', 'source_url': 'https://github.com/gin-gonic/gin/tree/v1.12.0', 'language': 'go'})
    project_id = project['id']
    receipt_path = project_build / 'verification/gin-sample.json'
    receipt_path.parent.mkdir(parents=True, exist_ok=True)
    receipt = {'project_id': project_id, 'name': name, 'source_commit': subprocess.check_output(['git', '-C', str(args.source), 'rev-parse', 'HEAD'], text=True).strip(), 'url': origin + '/codesets/' + project_id}
    receipt_path.write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps({'stage': 'authenticated-and-created', 'project_id': project_id}), flush=True)
    if args.force or project.get('analysis_status') not in ('analyzed', 'completed'):
        # The analysis sandbox is offline; resolve the pinned sample's dependencies first.
        log_path = project_build / 'logs/gin-dependencies.log'
        log_path.parent.mkdir(parents=True, exist_ok=True)
        (project_build / 'tmp').mkdir(parents=True, exist_ok=True)
        caches = [project_build / 'cache/go-analysis/modules', project_build / 'cache/go-analysis/build']
        for cache in caches:
            cache.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='gin-dependencies-', dir=project_build / 'tmp') as source:
            archive_data = subprocess.check_output(['git', '-C', str(args.source), 'archive', '--format=tar', 'HEAD'])
            with tarfile.open(fileobj=io.BytesIO(archive_data)) as archive:
                archive.extractall(source, filter='data')
            with log_path.open('w') as log:
                result = subprocess.run([
                    'docker', 'run', '--rm', '--memory=3g', '--cpus=2', '--pids-limit=256',
                    '--mount', f'type=bind,source={source},target=/source',
                    '--mount', f'type=bind,source={caches[0]},target=/go/pkg/mod',
                    '--mount', f'type=bind,source={caches[1]},target=/root/.cache/go-build',
                    '--workdir', '/source', '--entrypoint', '/bin/sh', 'code-scalpel-worker:latest',
                    '-ec', 'go mod download && go list ./...',
                ], stdout=log, stderr=subprocess.STDOUT)
            if result.returncode:
                raise RuntimeError('Gin dependency preparation failed; inspect the restricted deployment log')
        print(json.dumps({'stage': 'dependencies-prepared'}), flush=True)
        archive = project_build / 'fixtures/gin-v1.12.0.zip'
        subprocess.run(['git', '-C', str(args.source), 'archive', '--format=zip', '--output=' + str(archive), 'HEAD'], check=True)
        boundary = 'scalpel-' + uuid.uuid4().hex
        archive_bytes = archive.read_bytes()
        data = ('--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="gin-v1.12.0.zip"\r\nContent-Type: application/zip\r\n\r\n').encode() + archive_bytes + ('\r\n--' + boundary + '--\r\n').encode()
        upload = request('/projects/' + project_id + '/source-archive', data, method='POST', headers={'Content-Type': 'multipart/form-data; boundary=' + boundary})
        if not upload.get('success'):
            raise RuntimeError('Source archive upload did not succeed')
        job = request('/projects/' + project_id + '/analyze', {'language': 'go', 'force': args.force})
        receipt['job_id'] = job['id']
        receipt['upload_bytes'] = len(archive_bytes)
        receipt_path.write_text(json.dumps(receipt, indent=2) + '\n')
        print(json.dumps({'stage': 'uploaded-and-enqueued', 'job_id': job['id'], 'upload_bytes': len(archive_bytes)}), flush=True)
        deadline = time.monotonic() + args.timeout
        previous = None
        while time.monotonic() < deadline:
            job = request('/jobs/' + receipt['job_id'])
            state = (job.get('status'), job.get('progress'))
            if state != previous:
                print(json.dumps({'stage': 'analysis', 'status': state[0], 'progress': state[1]}), flush=True)
                previous = state
            if job.get('status') in ('completed', 'success'):
                break
            if job.get('status') in ('failed', 'canceled'):
                raise RuntimeError('Gin analysis reached a failure state; inspect the restricted worker logs')
            time.sleep(5)
        else:
            raise RuntimeError('Gin analysis did not finish before the configured deadline')
    project = request('/projects/' + project_id)
    receipt['analysis_status'] = project.get('analysis_status')
    receipt['stats'] = project.get('stats')
    receipt['file_count'] = project.get('file_count')
    engine = request('/projects/' + project_id + '/graph/search?q=Engine&limit=100')['items']
    serve_http = request('/projects/' + project_id + '/graph/search?q=ServeHTTP&limit=100')['items']
    witnesses = [
        item for item in engine + serve_http
        if item.get('qualified_name') in ('github.com/gin-gonic/gin.Engine', 'github.com/gin-gonic/gin.(Engine).ServeHTTP')
        and item.get('file') == 'gin.go' and item.get('start_line', 0) > 0
    ]
    receipt['semantic_witnesses'] = witnesses
    receipt['verified'] = receipt['analysis_status'] in ('analyzed', 'completed') and len(witnesses) == 2
    receipt_path.write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt), flush=True)
    if not receipt['verified']:
        raise RuntimeError('Gin project status or core semantic witnesses did not pass')


if __name__ == '__main__':
    main()
