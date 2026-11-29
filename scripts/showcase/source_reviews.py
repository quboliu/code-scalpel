"""Build project Space notes from files served by the analyzed release."""
from urllib.parse import urlencode


EVIDENCE = {
    'gin': {
        'module': ('go.mod', ('module ', 'go ')),
        'tests': ('context_test.go', ('func TestContextIsAborted(', 'func TestContextNext(')),
        'ci': ('.github/workflows/gin.yml', ('name: Run Tests', 'run: make test')),
    },
    'uuid': {
        'module': ('go.mod', ('module ',)),
        'tests': ('uuid_test.go', ('func TestUUID(', 'func TestFromBytes(', 'func TestRandomUUID(')),
        'ci': ('.github/workflows/tests.yaml', ('name: tests', '- run: go test -v ./...')),
    },
}

TITLES = {
    'module': ('go.mod-review.md', 'Module declaration', 'The stored release declares the following module and language directives.'),
    'tests': ('test-strategy.md', 'Upstream regression tests', 'These named tests are present in the tagged upstream source. The links open their definitions so a reviewer can inspect the assertions.'),
    'ci': ('ci-workflow.md', 'Continuous integration', 'The upstream workflow below names its test job and invokes the project test command.'),
}


def source_reviews(app, project):
    base = '/projects/' + app.id(project)
    for kind, (path, witnesses) in EVIDENCE[project].items():
        def publish():
            lines = app.api(base + '/files/content?' + urlencode({'path': path}))['content'].splitlines()
            target, title, intro = TITLES[kind]
            paragraphs = ['# ' + title, intro]
            for witness in witnesses:
                matches = [(i, line.strip()) for i, line in enumerate(lines, 1) if line.strip().startswith(witness)]
                if len(matches) != 1:
                    raise ValueError(f'{path} has {len(matches)} lines matching {witness}')
                number, text = matches[0]
                link = '/codesets/' + app.id(project) + '/files?' + urlencode({'path': path, 'line': number})
                paragraphs.append(f'[{path}:{number}]({link})\n\n```text\n{text}\n```')
            return app.api(base + '/space/items', {
                'path': target, 'item_type': 'file', 'visibility': 'project',
                'content': '\n\n'.join(paragraphs),
                'change_summary': 'Capture verified lines from the pinned release.',
            })
        app.once(project + '_evidence_' + kind, publish)
