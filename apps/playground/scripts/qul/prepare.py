"""Prepare a local Mushaf page from the matched QUL exports."""

import argparse
import base64
import hashlib
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import BadZipFile, ZipFile

from audit import ALL_PAGES, checked_layout, read_word_export

VERSE_NUMBER = re.compile('[٠-٩]+')


def token(glyph, arabic):
    location = glyph['location']

    if arabic['location'] != location:
        raise ValueError(f'Mismatched Arabic record for {location}')

    text = arabic['text']
    if VERSE_NUMBER.fullmatch(text):
        if int(text) != int(glyph['ayah']):
            raise ValueError(f'Unexpected verse number at {location}')

        return {'glyph': glyph['text'], 'text': text, 'ref': None}

    return {'glyph': glyph['text'], 'text': text, 'ref': location}


def prepare_page(rows, glyphs, arabic, page, font):
    if not font.startswith(b'wOF2'):
        raise ValueError(f'Page {page}: invalid WOFF2 signature')

    digest = base64.b64encode(hashlib.sha256(font).digest()).decode('ascii')
    lines = []

    for _, kind, centered, first, last, surah in rows:
        line = {'type': kind, 'centered': centered in (1, '1')}

        if kind == 'surah_name':
            line['surah'] = surah
        if kind == 'ayah':
            line['tokens'] = [
                token(glyphs[word_id], arabic[word_id])
                for word_id in range(first, last + 1)
            ]

        lines.append(line)

    return {'page': page, 'fontIntegrity': f'sha256-{digest}', 'lines': lines}


def prepare(layout, glyph_path, arabic_path, font_path, output, pages):
    glyphs = read_word_export(glyph_path)
    arabic = read_word_export(arabic_path)

    with closing(
        sqlite3.connect(f'{layout.resolve().as_uri()}?mode=ro', uri=True)
    ) as db:
        _, checked_pages = checked_layout(db, glyphs, pages)

    output.parent.mkdir(parents=True, exist_ok=True)
    with (
        ZipFile(font_path) as fonts,
        TemporaryDirectory(dir=output.parent) as temporary,
    ):
        staged = Path(temporary)
        for page, rows, _ in checked_pages:
            name = f'p{page}'
            font = fonts.read(f'{name}.woff2')
            prepared = prepare_page(rows, glyphs, arabic, page, font)
            (staged / f'{name}.woff2').write_bytes(font)
            (staged / f'{name}.json').write_text(
                json.dumps(prepared, ensure_ascii=False, separators=(',', ':')),
                encoding='utf-8',
            )

        output.mkdir(exist_ok=True)
        for asset in staged.iterdir():
            asset.replace(output / asset.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('layout', type=Path)
    parser.add_argument('glyphs', type=Path)
    parser.add_argument('arabic', type=Path)
    parser.add_argument(
        'fonts', type=Path, help='QUL ZIP archive containing the V2 page fonts'
    )
    parser.add_argument('output', type=Path)
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument('--pages', type=int, nargs='+', default=[1])
    selection.add_argument('--all', action='store_true', help='Prepare all 604 pages')
    args = parser.parse_args()
    if any(page not in ALL_PAGES for page in args.pages):
        parser.error('Page numbers must be between 1 and 604')

    try:
        prepare(
            args.layout,
            args.glyphs,
            args.arabic,
            args.fonts,
            args.output,
            ALL_PAGES if args.all else sorted(set(args.pages)),
        )
    except (
        OSError,
        sqlite3.Error,
        BadZipFile,
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
    ) as error:
        parser.exit(1, f'QUL page preparation failed: {error}\n')


if __name__ == '__main__':
    main()
