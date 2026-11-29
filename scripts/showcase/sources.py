"""Import the original tagged source and resolve witnesses from the product's graph."""
import io
import time
import uuid
import zipfile
from pathlib import Path
from urllib.parse import urlencode
from client import checksum
from source_reviews import source_reviews


def source_projects(app, archive):
    existing = app.api('/projects?page_size=100')['projects']
    gin = next(p for p in existing if p['name'] == 'Gin v1.12.0')
    app.record('gin', {'id': gin['id']})
    source_reviews(app, 'gin')
    name = 'Google UUID v1.6.0'
    app.ensure('uuid', '/projects?page_size=100', 'projects', {'name': name}, '/projects',
               {'name': name, 'language': 'go', 'source_type': 'zip_upload', 'visibility': 'private',
                'source_url': 'https://github.com/google/uuid/tree/v1.6.0',
                'description': 'Compare string parsing and random UUID creation in the released Go module, with source, graph evidence and review notes.'})
    prefix = '/projects/' + app.id('uuid')
    project = app.api(prefix)
    if project.get('analysis_status') not in ('completed','analyzed'):
        if not archive.is_file():
            raise ValueError('Supply the Go proxy module ZIP for github.com/google/uuid v1.6.0')
        stream = io.BytesIO()
        root = 'github.com/google/uuid@v1.6.0/'
        with zipfile.ZipFile(archive) as source, zipfile.ZipFile(stream, 'w', zipfile.ZIP_DEFLATED) as output:
            for member in source.infolist():
                name = member.filename
                if not name.startswith(root) or '..' in Path(name).parts:
                    raise ValueError('Unexpected source archive layout')
                relative = name[len(root):]
                if relative and not member.is_dir():
                    output.writestr(relative, source.read(member))
        zipped = stream.getvalue()
        def upload():
            boundary = 'showcase-' + uuid.uuid4().hex
            body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="google-uuid-v1.6.0.zip"\r\nContent-Type: application/zip\r\n\r\n'.encode() + zipped + f'\r\n--{boundary}--\r\n'.encode())
            result = app.api(prefix+'/source-archive', body, method='POST', headers={'Content-Type':'multipart/form-data; boundary='+boundary})
            if not result.get('success'):
                raise RuntimeError('UUID source archive was not accepted')
            return {'module_zip_sha256': checksum(archive.read_bytes())}
        app.once('uuid_upload', upload)
        source_reviews(app, 'uuid')
        job = app.once('uuid_job', lambda: {'id':app.api(prefix+'/analyze', {'language':'go'})['id']})
        for _ in range(200):
            status = app.api('/jobs/'+job['id'])['status']
            if status in ('success','completed'):
                break
            if status in ('failed','canceled'):
                raise RuntimeError('UUID analysis failed; inspect project job '+job['id'])
            time.sleep(2)
        else:
            raise TimeoutError('UUID analysis still running')
    signatures = {
        'gin': [('ServeHTTP','github.com/gin-gonic/gin.(Engine).ServeHTTP','gin.go'),('Next','github.com/gin-gonic/gin.(Context).Next','context.go'),('handleHTTPRequest','github.com/gin-gonic/gin.(Engine).handleHTTPRequest','gin.go')],
        'uuid': [('Parse','github.com/google/uuid.Parse','uuid.go'),('ParseBytes','github.com/google/uuid.ParseBytes','uuid.go'),('NewRandom','github.com/google/uuid.NewRandom','version4.go')]}
    for key, queries in signatures.items():
        prefix = '/projects/' + app.id(key)
        points = []
        for query, qualified, filename in queries:
            result = app.api(prefix+'/graph/search?'+urlencode({'q':query,'limit':100}))
            node = next(n for n in result['items'] if n['qualified_name']==qualified and n['file']==filename)
            line = node['start_line']
            src = app.api(prefix+'/files/content?'+urlencode({'path':filename}))['content']
            snippet = src.splitlines()[line-1]
            if query+'(' not in snippet:
                raise RuntimeError(f'{filename}:{line} does not match {qualified}')
            points.append({'name':query, 'qualified_name':qualified,'file':filename,'line':line,'signature':snippet.strip()})
        app.record(key+'_source', {'points':points,'stats':app.api(prefix)['stats']})
