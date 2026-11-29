#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.13.4", "markdownify==1.2.0"]
# ///
"""Populate the existing local demo account through ordinary product APIs."""
import argparse
import os
from pathlib import Path
from client import Showcase
from sources import source_projects
from library import library


def main():
    root = Path(os.environ.get('CS_BUILD_ROOT', str(Path.home()/'BUILD'))) / 'projs/code-scalpel'
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--access', type=Path, default=root/'secrets/access.txt')
    parser.add_argument('--state-dir', type=Path, default=root/'verification/showcase')
    parser.add_argument('--uuid-archive', type=Path, default=root/'cache/go-gate/modules/cache/download/github.com/google/uuid/@v/v1.6.0.zip')
    parser.add_argument('--phase', choices=('all','sources','library','workspace','operations','gallery','readings','studio','studio-reading','verify'), default='all')
    args = parser.parse_args()
    app = Showcase(args.access, args.state_dir)
    if args.phase in ('all','sources'):
        source_projects(app,args.uuid_archive)
    if args.phase in ('all','library'):
        library(app)
    if args.phase in ('all','workspace'):
        from workspace import workspace
        workspace(app)
    if args.phase in ('all','operations'):
        from operations import operations
        operations(app)
    if args.phase in ('all','gallery'):
        from gallery import gallery
        gallery(app)
    if args.phase in ('all','readings'):
        from import_readings import readings
        readings(app,args.state_dir/'articles')
    if args.phase in ('all','studio'):
        from studio_materials import studio_materials
        studio_materials(app)
    if args.phase in ('all','studio-reading'):
        from prompt_caching import import_article
        import_article(app, args.state_dir/'articles')
    if args.phase in ('all','verify'):
        from verify import verify
        verify(app)


if __name__ == '__main__':
    main()
