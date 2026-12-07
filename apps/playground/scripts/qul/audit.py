"""Inspect local QUL layout and glyph exports before assets are generated."""

import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

SAMPLE_PAGES = (1, 2, 3, 302, 604)
ALL_PAGES = range(1, 605)


def sha256(path):
    digest = hashlib.sha256()

    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(128 * 1024), b''):
            digest.update(chunk)

    return digest.hexdigest()


def read_word_export(path):
    with path.open(encoding='utf-8') as source:
        records = json.load(source)

    indexed = {}

    for location, record in records.items():
        word_id = record['id']
        parts = (record['surah'], record['ayah'], record['word'])
        text = record['text']

        if type(word_id) is not int or word_id < 1:
            raise ValueError(f'Invalid glyph ID at {location}')
        if word_id in indexed:
            raise ValueError(f'Duplicate glyph ID {word_id}')
        if record['location'] != location or ':'.join(map(str, parts)) != location:
            raise ValueError(f'Inconsistent glyph location {location}')
        if not isinstance(text, str) or not text.strip():
            raise ValueError(f'Empty glyph text at {location}')

        indexed[word_id] = record

    return indexed


def layout_rows(db, page):
    return db.execute(
        """
        SELECT line_number, line_type, is_centered, first_word_id, last_word_id, surah_number
        FROM pages WHERE page_number = ? ORDER BY line_number
        """,
        (page,),
    ).fetchall()


def audit_page(rows, glyph_ids, page, previous_end):
    glyph_count = 0

    if not rows:
        raise ValueError(f'Page {page}: no layout lines')

    for expected_line, line in enumerate(rows, start=1):
        number, kind, centered, first, last, surah = line
        context = f'Page {page}, line {number}'

        if number != expected_line:
            raise ValueError(
                f'Page {page}: expected line {expected_line}, found {number}'
            )
        if centered not in (0, 1, '0', '1'):
            raise ValueError(f'{context}: invalid centering')
        if kind in ('surah_name', 'basmallah'):
            if kind == 'surah_name' and (
                type(surah) is not int or not 1 <= surah <= 114
            ):
                raise ValueError(f'{context}: invalid surah number')
            if kind == 'basmallah' and centered not in (1, '1'):
                raise ValueError(f'{context}: basmallah must be centered')

            continue
        if kind != 'ayah':
            raise ValueError(f'{context}: unknown line type {kind!r}')
        if type(first) is not int or type(last) is not int or not 1 <= first <= last:
            raise ValueError(f'{context}: invalid glyph range')
        if first <= previous_end:
            raise ValueError(f'{context}: glyph range out of order')

        for word_id in range(first, last + 1):
            if word_id not in glyph_ids:
                raise ValueError(f'{context}: missing glyph ID {word_id}')

        glyph_count += last - first + 1
        previous_end = last

    if not glyph_count:
        raise ValueError(f'Page {page}: no glyph records')

    return glyph_count, previous_end


def checked_layout(db, glyphs, pages):
    metadata = db.execute(
        'SELECT name, number_of_pages, lines_per_page, font_name FROM info'
    ).fetchall()
    if len(metadata) != 1 or metadata[0][1] != len(ALL_PAGES):
        raise ValueError('Expected a single 604-page layout in the info table')

    layout = []
    previous_end = 0
    for page in pages:
        rows = layout_rows(db, page)
        count, previous_end = audit_page(rows, glyphs, page, previous_end)
        layout.append((page, rows, count))

    if len(pages) == len(ALL_PAGES) and sum(count for _, _, count in layout) != len(
        glyphs
    ):
        raise ValueError('The complete layout does not account for every glyph record')

    return metadata[0], layout


def audit(layout_path, glyph_path, all_pages=False):
    glyphs = read_word_export(glyph_path)
    with closing(
        sqlite3.connect(f'{layout_path.resolve().as_uri()}?mode=ro', uri=True)
    ) as db:
        (name, pages, line_count, font), layout = checked_layout(
            db, glyphs, ALL_PAGES if all_pages else SAMPLE_PAGES
        )

    return {
        'layout': {
            'name': name,
            'pages': pages,
            'linesPerPage': line_count,
            'fontName': font,
            'sha256': sha256(layout_path),
        },
        'glyphs': {'sha256': sha256(glyph_path)},
        'samples': [
            {'page': page, 'lines': len(rows), 'glyphRecords': count}
            for page, rows, count in layout
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('layout', type=Path, help='QUL KFGQPC V2 layout SQLite export')
    parser.add_argument('glyphs', type=Path, help='QUL QPC V2 word-by-word JSON export')
    parser.add_argument('--all', action='store_true', help='Audit all 604 pages')
    args = parser.parse_args()

    try:
        report = audit(args.layout, args.glyphs, args.all)
    except (
        OSError,
        sqlite3.Error,
        ValueError,
        AttributeError,
        TypeError,
        KeyError,
    ) as error:
        parser.exit(1, f'QUL source audit failed: {error}\n')

    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
