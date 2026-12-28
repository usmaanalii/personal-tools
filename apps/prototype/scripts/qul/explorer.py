"""Prepare private per-surah files for local QUL development."""

import hashlib
import json
import sqlite3
from collections import defaultdict
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

APP = Path(__file__).resolve().parents[2]
DOWNLOADS = APP / 'data/qul/downloads'
AUDIO = 'ayah-recitation-mahmoud-khalil-al-husary-murattal-hafs-957.json'
TRANSLATION = 'quran-en-pickthall-simple.json'
TAFSIR = 'abridged-explanation-of-the-quran.json'
CHECKSUMS = {
    AUDIO: 'a1f68ff1f017bdf8af4a76910b48c996',
    TRANSLATION: '2033d7a8d067791bb16079c487a39756',
    TAFSIR: 'f08298c53976f6e948d188bf62b71cb3',
    'matching-ayah.json': '622c52a965b206ec77bd7df10851d510',
    'quran-metadata-juz.json': '66016730a9ea6e60a53cadb0e4e07f1b',
    'word-root.db': 'bb0c252b20ccdda0cec94d7d440560d3',
    'word-lemma.db': '28272b6d22288360e61a85c0eae28362',
    'topics.db': 'ca782ce127b5e3d35d8096a67fd7fdc4',
}


def read_export(name):
    archive = DOWNLOADS / f'{name}.zip'

    if (
        hashlib.md5(archive.read_bytes(), usedforsecurity=False).hexdigest()
        != CHECKSUMS[name]
    ):
        raise ValueError(f'Unexpected QUL release for {name}')

    with ZipFile(archive) as bundle:
        return bundle.read(name)


def rows(name, query):
    with TemporaryDirectory() as folder:
        path = Path(folder) / name
        path.write_bytes(read_export(name))

        with closing(sqlite3.connect(f'{path.as_uri()}?mode=ro', uri=True)) as db:
            return db.execute(query).fetchall()


def group_words(name, query):
    grouped = defaultdict(dict)

    for ref, value in rows(name, query):
        grouped[ref.rsplit(':', 1)[0]][ref] = ' '.join(value.split())

    return grouped


def page_words(directory):
    words = defaultdict(list)

    for page in sorted(directory.glob('p*.json'), key=lambda path: int(path.stem[1:])):
        for line in json.loads(page.read_text())['lines']:
            for token in line.get('tokens', []):
                ref = token['ref']

                if ref:
                    words[ref.rsplit(':', 1)[0]].append(ref)

    return words


def prepare(output):
    words = page_words(APP / 'public/qul')

    if words != page_words(APP / 'public/qul-1405h'):
        raise ValueError('Mushaf word references disagree')

    roots = group_words(
        'word-root.db',
        'SELECT word_location, arabic_trilateral FROM root_words JOIN roots ON root_id = id',
    )
    lemmas = group_words(
        'word-lemma.db',
        'SELECT word_location, text FROM lemma_words JOIN lemmas ON lemma_id = id',
    )
    topics = defaultdict(list)

    for name, keys in rows(
        'topics.db', 'SELECT name, ayahs FROM topics WHERE ayahs IS NOT NULL'
    ):
        for key in keys.split(','):
            topics[key.strip()].append(name)

    audio = json.loads(read_export(AUDIO))
    translations = json.loads(read_export(TRANSLATION))
    tafsir = json.loads(read_export(TAFSIR))
    similar = json.loads(read_export('matching-ayah.json'))
    parts = json.loads(read_export('quran-metadata-juz.json'))
    starts = {part['first_verse_key']: part['juz_number'] for part in parts.values()}
    chapters = defaultdict(dict)
    juz = 0

    for key in sorted(translations, key=lambda item: tuple(map(int, item.split(':')))):
        chapter, verse = key.split(':')
        juz = starts.get(key, juz)
        commentary = tafsir[key] if isinstance(tafsir[key], str) else key
        recording = audio[key]

        if (recording['surah_number'], recording['ayah_number']) != (
            int(chapter),
            int(verse),
        ):
            raise ValueError(f'Mismatched audio at {key}')

        chapters[chapter][key] = {
            'roots': roots[key],
            'lemmas': lemmas[key] if lemmas[key].keys() <= set(words[key]) else None,
            'sync': [f'{key}:{segment[0]}' for segment in recording['segments']]
            == words[key],
            'topics': topics[key],
            'similar': similar.get(key, []),
            'translation': translations[key]['t'],
            'commentary': tafsir[commentary]['text'],
            'commentaryKey': commentary,
            'audio': recording,
            'juz': juz,
        }

    output.mkdir(parents=True, exist_ok=True)

    for number, chapter in chapters.items():
        (output / f'{number}.json').write_text(
            json.dumps(chapter, ensure_ascii=False), encoding='utf-8'
        )


if __name__ == '__main__':
    prepare(DOWNLOADS / 'explorer')
