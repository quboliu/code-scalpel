"""Small authenticated client and restartable local receipt for the showcase."""
import fcntl
import hashlib
import json
import os
import re
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


class Showcase:
    def __init__(self, access, directory):
        settings = dict(line.split(': ', 1) for line in access.read_text().splitlines() if ': ' in line)
        self.origin = settings['URL'].rstrip('/')
        self.token = None
        directory.mkdir(parents=True, exist_ok=True)
        self.lock = (directory / 'preload.lock').open('a')
        fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        self.path = directory / 'showcase.json'
        login = {'username': settings['Username']} if settings.get('Username') else {'email': settings['Email']}
        auth = self.api('/auth/login', {**login, 'password': settings['Password']})
        self.token = auth['token']
        self.owner = auth['user']['id']
        self.state = json.loads(self.path.read_text()) if self.path.exists() else {'owner': self.owner, 'items': {}}
        if self.state['owner'] != self.owner:
            raise ValueError('Showcase receipt belongs to a different account')
        self.items = self.state['items']

    def api(self, path, body=None, method=None, headers=None):
        if not path.startswith('/') or urlsplit(path).netloc:
            raise ValueError('API paths must be local')
        hdr = dict(headers or {})
        if self.token:
            hdr['Authorization'] = 'Bearer ' + self.token
        data = body
        if body is not None and not isinstance(body, bytes):
            data = json.dumps(body).encode()
            hdr['Content-Type'] = 'application/json'
        req = Request(self.origin + '/api/v1' + path, data=data, headers=hdr, method=method)
        for attempt in range(4):
            try:
                with urlopen(req, timeout=180) as response:
                    value = response.read()
                    return json.loads(value) if value.strip() else {}
            except HTTPError as exc:
                if exc.code == 429 and attempt < 3:
                    time.sleep(3 + attempt)
                    continue
                try:
                    error = json.loads(exc.read())
                    info = str(error.get('error') or error.get('message') or '')[:250]
                except ValueError:
                    info = ''
                raise RuntimeError(f'{req.get_method()} {path} returned HTTP {exc.code} {info}') from None

    def save(self):
        tmp = self.path.with_suffix('.tmp')
        tmp.write_text(json.dumps(self.state, indent=2, ensure_ascii=False) + '\n')
        os.replace(tmp, self.path)

    def record(self, key, data):
        self.items[key] = data
        self.save()
        return data

    def once(self, key, action):
        if key not in self.items:
            result = action()
            self.record(key, result)
            print('Saved', key, flush=True)
        return self.items[key]

    def ensure(self, key, listing, field, match, path, payload):
        if key not in self.items:
            result = self.api(listing)
            rows = result[field] if isinstance(result, dict) else result
            found = next((row for row in rows or [] if all(row.get(k) == v for k, v in match.items())), None)
            row = found or self.api(path, payload)
            return self.record(key, {'id': row['id']})
        return self.items[key]

    def id(self, key):
        return self.items[key]['id']


def plate_content(markdown):
    nodes = []
    for block in markdown.strip().split('\n\n'):
        if block.startswith('#'):
            title = block.lstrip('#').strip()
            level = min(6, len(block) - len(block.lstrip('#')))
            nodes.append({'type': 'h'+str(level), 'children': [{'text': title}]})
        else:
            inline = []
            cursor = 0
            for match in re.finditer(r'\[([^\]]+)\]\(([^)]+)\)', block):
                if match.start() > cursor:
                    inline.append({'text':block[cursor:match.start()]})
                inline.append({'type':'a','url':match.group(2),'children':[{'text':match.group(1)}]})
                cursor = match.end()
            if cursor < len(block):
                inline.append({'text':block[cursor:]})
            nodes.append({'type':'p','children':inline})
    return nodes


def checksum(data):
    return hashlib.sha256(data).hexdigest()
