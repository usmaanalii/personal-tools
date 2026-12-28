"""Index private QUL browser bundles by catalogue ID and surah."""

import hashlib
import json
import sqlite3
from collections import defaultdict
from contextlib import closing
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from explorer import APP, DOWNLOADS

# Two browser downloads agreed with each other but differed from the catalogue.
BROWSER_DIGESTS = {
    'tafsir-ibn-uthaymeen.json.zip': '46b363436b272bbcd47407bf3bde775f5860ce413b2c67a7f4b6c9a46bb64d34',
    'tafsir-ibn-uthaymeen.db.zip': '33c3b4c46bffef9a6f42aea710f82f4830cc0b23ae93fcdffaaccd0de67a1963',
}


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))


def read_json(payload):
    with ZipFile(BytesIO(payload)) as archive:
        name = next(n for n in archive.namelist() if n.endswith('.json'))
        return json.loads(archive.read(name))


def by_surah(records):
    chapters = defaultdict(dict)

    for key, record in records.items():
        chapter = int(key.split(':')[0])
        chapters[chapter][key] = record

        if isinstance(record, str) and record in records:
            chapters[chapter][record] = records[record]

    return chapters


def metadata(slug, records):
    if slug == 'surah-names':
        return records

    if slug in {'ayah', 'sajda'}:
        return {row['verse_key']: row for row in records.values()}

    return {
        f'{chapter}:{verse}': row
        for row in records.values()
        for chapter, span in row['verse_mapping'].items()
        for verse in range(int(span.split('-')[0]), int(span.split('-')[-1]) + 1)
    }


def database_rows(payload, slug, kind):
    with (
        ZipFile(BytesIO(payload)) as archive,
        closing(sqlite3.connect(':memory:')) as db,
    ):
        db.deserialize(
            archive.read(next(n for n in archive.namelist() if n.endswith('.db')))
        )
        db.execute('pragma trusted_schema=off')
        db.execute('pragma query_only=on')
        db.row_factory = sqlite3.Row

        if kind == 'ayah-topics':
            topics = defaultdict(list)
            for name, keys in db.execute(
                'SELECT name, ayahs FROM topics WHERE ayahs IS NOT NULL'
            ):
                for key in filter(None, map(str.strip, keys.split(','))):
                    topics[key].append(name)
            return topics

        if kind == 'mushaf-layout':
            pages = defaultdict(list)
            for row in db.execute(
                'SELECT * FROM pages ORDER BY page_number, line_number'
            ):
                pages[str(row['page_number'])].append(dict(row))
            return pages

        if slug == 'ayah-theme':
            return {
                f'{row["surah_number"]}:{verse}': dict(row)
                for row in db.execute('SELECT * FROM themes')
                for verse in range(row['ayah_from'], row['ayah_to'] + 1)
            }

        queries = {
            'ayah-root': 'SELECT verse_key, text FROM roots',
            'ayah-stem': 'SELECT verse_key, text FROM stems',
            'ayah-lemma': 'SELECT verse_key, text FROM lemmas',
            'word-stem': 'SELECT word_location, text FROM stem_words JOIN stems ON stem_id=id',
            'word-lemma': 'SELECT word_location, text FROM lemma_words JOIN lemmas ON lemma_id=id',
            'quran-word-roots': 'SELECT word_location, arabic_trilateral FROM root_words JOIN roots ON root_id=id',
        }
        return dict(db.execute(queries[slug]))


def font_samples(payload, output):
    with ZipFile(BytesIO(payload)) as archive:
        samples = {}
        for name in archive.namelist():
            path = Path(name)
            if '__MACOSX' in name or path.suffix not in {
                '.svg',
                '.woff2',
                '.ttf',
                '.otf',
            }:
                continue

            if path.suffix == '.svg':
                samples[str(int(path.stem.split('-')[-1]))] = {
                    'svg': archive.read(name).decode()
                }
                continue

            page = (
                path.stem[1:]
                if path.stem.startswith('p') and path.stem[1:].isdigit()
                else '1'
            )
            filename = f'{page}{path.suffix}'
            output.mkdir(parents=True, exist_ok=True)
            (output / filename).write_bytes(archive.read(name))
            samples[page] = {'font': filename, 'source': path.name}

        return samples or None


def get_records(resource, file, payload, output):
    kind = resource['type']
    slug = resource['toParam']

    if kind == 'font' and file['format'] in {'font', 'svg'}:
        return font_samples(payload, output)

    if kind == 'mushaf-layout' and file['format'] == 'sqlite':
        return database_rows(payload, slug, kind)

    if slug == 'ligature-basd-svg-mushaf':
        with ZipFile(BytesIO(payload)) as archive:
            return {
                str(int(Path(name).stem)): {'svg': archive.read(name).decode()}
                for name in archive.namelist()
                if name.endswith('.svg') and Path(name).stem.isdecimal()
            }

    if kind == 'mushaf-layout':
        return None

    if kind in {'morphology', 'ayah-theme', 'ayah-topics'}:
        return database_rows(payload, slug, kind)

    if file['format'] != 'json':
        return None

    if kind == 'quran-metadata':
        return metadata(slug, read_json(payload))

    if kind == 'recitation':
        with ZipFile(BytesIO(payload)) as audio:
            if 'surah.json' in audio.namelist():
                tracks = json.loads(audio.read('surah.json'))
                assigned = {
                    key: track
                    for key, track in tracks.items()
                    if key and track['surah_number']
                }
                return {**assigned, **json.loads(audio.read('segments.json'))}

        return read_json(payload)

    if kind == 'mutashabihat':
        with ZipFile(BytesIO(payload)) as archive:
            phrases = json.loads(archive.read('phrases.json'))
            references = json.loads(archive.read('phrase_verses.json'))
            return {
                key: [{'id': number, **phrases[str(number)]} for number in numbers]
                for key, numbers in references.items()
            }

    if kind in {
        'tafsir',
        'translation',
        'transliteration',
        'surah-info',
        'similar-ayah',
        'quran-script',
    }:
        return read_json(payload)

    return None


def prepare_library(folder, output, ids=None):
    resources = json.loads((APP / 'src/features/qul/catalogue.json').read_text())
    manifest = json.loads((folder / 'manifest.json').read_text())['resources']
    selected = {
        item['toParam']: item for item in resources if ids is None or item['id'] in ids
    }
    imported = set()

    for path in sorted(folder.glob('qul-*.zip')):
        with ZipFile(path) as bundle:
            for name in sorted(bundle.namelist(), key=lambda n: 'woff2' not in n):
                slug = Path(name).parent.name
                if slug not in selected:
                    continue

                resource = selected[slug]
                files = manifest[slug]['files']
                payload = bundle.read(name)
                digest = hashlib.md5(payload, usedforsecurity=False).hexdigest()
                file = next((f for f in files if f['md5'] == digest), None)

                if not file and slug == 'tafsir-ibn-uthaymeen':
                    file = next(
                        (
                            f
                            for f in files
                            if BROWSER_DIGESTS.get(f['filename'])
                            == hashlib.sha256(payload).hexdigest()
                        ),
                        None,
                    )

                if not file:
                    raise ValueError(f'Unexpected archive for {name}')

                number = resource['id']
                if number in imported:
                    continue

                records = get_records(resource, file, payload, output / str(number))
                if records is None:
                    continue

                chapters = by_surah(records)
                if resource['type'] in {'mushaf-layout', 'font'}:
                    write(output / str(number) / 'pages.json', sorted(chapters))
                else:
                    for chapter in range(1, 115):
                        chapters.setdefault(chapter, {})

                for chapter, rows in chapters.items():
                    write(output / str(number) / f'{chapter}.json', rows)

                imported.add(number)

    write(output / 'index.json', sorted(imported))


if __name__ == '__main__':
    prepare_library(DOWNLOADS / 'library-input', DOWNLOADS / 'library')
