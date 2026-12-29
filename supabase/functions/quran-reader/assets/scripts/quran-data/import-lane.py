"""Import the pinned Alpheios/Perseus Lane XML into inert reading data."""

import argparse
import gzip
import hashlib
import json
import re
import tarfile
import unicodedata
from itertools import groupby
from pathlib import Path
from xml.etree import ElementTree as ET

from lexicon import coverage, load_inventory

ASSETS = Path(__file__).resolve().parents[2]
COMMIT = '7dd04e1182c13a4b0883978867d2a3b04616542a'
SOURCE_SHA256 = '633b60ec3dbccb8c5214dcb0dcdfb5979f26610789093dc18c32780ce2bb6b05'
SOURCE_URL = 'https://github.com/alpheios-project/lan'
XML_DIRECTORY = 'db/lexica/ara/lan/'
PACK_SIZE = 32
ADAPTATION = '\nAdaptation: XML converted to structured text with Arabic, emphasis, forms and sense boundaries; selected entries mapped to Quranic Arabic Corpus roots/lemmas. Adapted data: CC BY-SA 3.0 US.\n'


def runs(element, lang=None, emphasis=False):
    language = element.get('lang', lang)
    italic = emphasis or element.get('rend') == 'ital'
    if element.tag == 'pb':
        return [
            {
                'text': ' [Source page ' + element.get('n', '') + '] ',
                'lang': None,
                'emphasis': False,
            }
        ]
    first = (
        [{'text': element.text, 'lang': language, 'emphasis': italic}]
        if element.text
        else []
    )
    children = [
        item
        for child in element
        for item in (
            runs(child, language, italic)
            + (
                [{'text': child.tail, 'lang': language, 'emphasis': italic}]
                if child.tail
                else []
            )
        )
    ]
    return first + children


def blocks(entry):
    first = (
        [
            {
                'kind': 'text',
                'label': '',
                'runs': [{'text': entry.text, 'lang': None, 'emphasis': False}],
            }
        ]
        if entry.text
        else []
    )
    return first + [
        block
        for child in entry
        for block in (
            [
                {
                    'kind': 'sense'
                    if child.tag == 'milestone'
                    else 'form'
                    if child.tag == 'form'
                    else 'text',
                    'label': child.get('n', '') if child.tag == 'milestone' else '',
                    'runs': runs(child),
                }
            ]
            + (
                [
                    {
                        'kind': 'text',
                        'label': '',
                        'runs': [{'text': child.tail, 'lang': None, 'emphasis': False}],
                    }
                ]
                if child.tail
                else []
            )
        )
    ]


def source_root_groups(raw, reviewed_ids, expanded):
    # The pinned XML uses double-quoted IDs. This only skips negative files;
    # parsed entry IDs and source root groups still decide every positive match.
    if not expanded and not any(
        f'id="{entry}"'.encode() in raw for entry in reviewed_ids
    ):
        return []

    return ET.fromstring(raw).findall('.//div2')


def reading_key(word):
    text = unicodedata.normalize('NFC', word).replace('ٓ', '').replace('ءَا', 'آ')
    text = re.sub(r'(.)آ', r'\1ا', text)
    text = re.sub(r'([ًٌٍَُِ])ّ', r'ّ\1', text)
    text = re.sub('^ٱ', 'اِ', text).replace('ىٰ', 'ى')
    text = re.sub('َ?ٰ', 'َا', text)
    text = re.sub(r'(?<![َُِْ])ى$', 'َا', text).replace('ى', 'ي').replace('ْ', '')
    text = re.sub('َي$', 'َا', text)
    text = re.sub(r'^(.)ّ', r'\1', text)

    return re.sub('[ًٌٍَُِ]$', '', text)


def root_key(root):
    letters = root.translate(str.maketrans('ىأإؤئء', 'يااااا'))

    return re.sub(r'^(.)(.)\2$', r'\1\2', letters)


def variant_keys(headword, root):
    first = headword.split(' ', 1)[0]
    citation = first.removesuffix('هُ').rstrip('ًٌٍ')

    keys = [(reading_key(headword), ''), (reading_key(citation), root_key(root))]

    if root and citation.startswith('ال'):
        return [*keys, (reading_key(citation[2:]), root_key(root))]

    return keys


def variant_index(inventory):
    stems = {
        (stem['lemma'], stem['root'] or '')
        for word in inventory.get('words', [])
        for stem in word['stems']
        if stem['lemma']
    }
    variants = {}

    for lemma, root in stems:
        variants.setdefault((reading_key(lemma), root_key(root)), set()).add(
            (lemma, root)
        )

    return variants


def read_entries(
    archive, reviewed_ids, roots, lemmas, indexed_headwords, expanded, variants
):
    files = sorted(
        name
        for name in archive.getnames()
        if f'/{XML_DIRECTORY}' in name and name.endswith('.xml')
    )

    for name in files:
        file = Path(name).name
        raw = archive.extractfile(name).read()
        for group in source_root_groups(raw, reviewed_ids, expanded):
            heading = group.find('head')
            root = ''.join(heading.itertext()).strip() if heading is not None else ''

            for entry in group.findall('entryFree'):
                entry_id = entry.get('id')
                headword = entry.get('key')
                if not entry_id or not headword:
                    continue
                if (
                    entry_id not in reviewed_ids
                    and root not in roots
                    and headword not in lemmas
                    and not any(key in variants for key in variant_keys(headword, root))
                ):
                    continue
                if expanded and (entry_id, headword) not in indexed_headwords:
                    continue

                yield {
                    'id': entry_id,
                    'headword': headword,
                    'root': root,
                    'file': file,
                    'sourceUrl': f'{SOURCE_URL}/blob/{COMMIT}/{XML_DIRECTORY}{file}',
                    'blocks': blocks(entry),
                }


def index_entries(entries, field, keys):
    def value(entry):
        return entry[field]

    return {
        key: sorted({entry['id'] for entry in group}, key=entry_number)
        for key, group in groupby(sorted(entries, key=value), key=value)
        if key in keys
    }


def entry_number(entry_id):
    return int(entry_id[1:])


def write_expanded_catalogue(
    output, complete, roots, lemmas, mappings, inventory, variants
):
    root_index = index_entries(complete.values(), 'root', roots)
    aliases = {}
    preferred = {}

    for entry in complete.values():
        keys = variant_keys(entry['headword'], entry['root'])
        candidates = {pair for key in keys for pair in variants.get(key, ())}

        for lemma, root in candidates:
            target = preferred if root in root_index else aliases
            target.setdefault(lemma, set()).add(entry['id'])

    exact = index_entries(complete.values(), 'headword', lemmas)
    combined = {
        lemma: sorted(set(ids) | preferred.get(lemma, set()), key=entry_number)
        for lemma, ids in exact.items()
    }
    catalogue = {
        'roots': root_index,
        'preferred': {
            key: sorted(ids, key=entry_number) for key, ids in preferred.items()
        },
        'lemmas': {key: sorted(ids, key=entry_number) for key, ids in aliases.items()}
        | combined
        | mappings['lemmas'],
    }
    ordered = sorted(complete.values(), key=lambda entry: entry_number(entry['id']))
    packs = {
        f'packs/{ordered[offset]["id"]}.json.gz': {
            entry['id']: entry for entry in ordered[offset : offset + PACK_SIZE]
        }
        for offset in range(0, len(ordered), PACK_SIZE)
    }
    (output / 'packs').mkdir(exist_ok=True)

    for path in (output / 'packs').glob('*.json.gz'):
        if str(path.relative_to(output)) not in packs:
            path.unlink()

    for path in (output / 'lane').glob('*.json.gz'):
        path.unlink()

    for path, entries in packs.items():
        data = json.dumps(entries, ensure_ascii=False, sort_keys=True) + '\n'
        (output / path).write_bytes(
            gzip.compress(data.encode(), compresslevel=6, mtime=0)
        )

    catalogue['entryFiles'] = {
        entry_id: path for path, entries in packs.items() for entry_id in entries
    }
    report = coverage(inventory, mappings, catalogue)
    (output / 'catalogue.json').write_text(
        json.dumps(catalogue, ensure_ascii=False, sort_keys=True) + '\n'
    )
    (output / 'coverage.json').write_text(
        json.dumps(report, ensure_ascii=False, sort_keys=True) + '\n'
    )


def generate(output, source, mappings_file, notices_only=False, expanded=False):
    archive_sha256 = hashlib.sha256(source.read_bytes()).hexdigest()
    if archive_sha256 != SOURCE_SHA256:
        raise ValueError('Source checksum mismatch')
    mappings = json.loads(mappings_file.read_text(encoding='utf-8'))
    ids = {
        entry
        for group in ('roots', 'lemmas')
        for entries in mappings[group].values()
        for entry in entries
    }
    with tarfile.open(source) as archive:
        notice = archive.extractfile('lan-' + COMMIT + '/README.md').read().decode()
        if notices_only:
            output.mkdir(parents=True, exist_ok=True)
            if any(path.name != 'NOTICE.txt' for path in output.iterdir()):
                raise ValueError(
                    'Move dictionary assets out of the browser notices directory'
                )
            (output / 'NOTICE.txt').write_text(notice + ADAPTATION, encoding='utf-8')
            return
        source_index = archive.extractfile(
            f'lan-{COMMIT}/db/indexes/ara-lan-index.xml'
        ).read()
        indexed_headwords = {
            (entry.get('id'), entry.get('lemma'))
            for entry in ET.fromstring(source_index)
        }
        indexed_ids = {entry_id for entry_id, _ in indexed_headwords}
        if not ids.issubset(indexed_ids):
            raise ValueError('Mapping entry is absent from the pinned source index')
        inventory = load_inventory() if expanded else {'roots': []}
        roots = set(inventory['roots'])
        lemmas = set(inventory.get('lemmas', []))
        variants = variant_index(inventory)

        available = list(
            read_entries(
                archive, ids, roots, lemmas, indexed_headwords, expanded, variants
            )
        )

    entries = [entry for entry in available if entry['id'] in ids]
    by_id = {entry['id']: entry for entry in entries}
    if ids != set(by_id):
        raise ValueError('Mapping entry is absent from the pinned lexicon XML')
    if any(
        by_id[entry]['root'] != root
        for root, entries in mappings['roots'].items()
        for entry in entries
    ):
        raise ValueError('Mapping root does not match source root')
    legacy_directory = output / 'lane'
    legacy_directory.mkdir(parents=True, exist_ok=True)

    for path in legacy_directory.glob('n*.json'):
        if path.stem not in ids:
            path.unlink()

    for entry in entries:
        path = legacy_directory / f'{entry["id"]}.json'
        path.write_text(json.dumps(entry, ensure_ascii=False) + '\n')

    if expanded:
        complete = {entry['id']: entry for entry in available} | by_id
        write_expanded_catalogue(
            output, complete, roots, lemmas, mappings, inventory, variants
        )

    (output / 'index.json').write_text(json.dumps(mappings, ensure_ascii=False) + '\n')
    (output / 'NOTICE.txt').write_text(notice + ADAPTATION, encoding='utf-8')
    manifest = {
        'commit': COMMIT,
        'source': SOURCE_URL,
        'archiveSha256': archive_sha256,
        'licence': 'CC BY-SA 3.0 US',
        'files': {
            str(path.relative_to(output)): hashlib.sha256(path.read_bytes()).hexdigest()
            for path in sorted(output.rglob('*'))
            if path.is_file() and path.name != 'manifest.json'
        },
    }
    (output / 'manifest.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n'
    )


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path)
    parser.add_argument(
        '--source', type=Path, default=ASSETS / 'data/lane/source/lane-7dd04e1.tar.gz'
    )
    parser.add_argument(
        '--mappings', type=Path, default=ASSETS / 'data/lane/mappings.json'
    )
    parser.add_argument('--notices-only', action='store_true')
    parser.add_argument('--expanded', action='store_true')
    args = parser.parse_args()
    default_output = (
        Path.cwd() / 'public/quran-lexicons'
        if args.notices_only
        else ASSETS.parent / 'lane-data'
    )
    generate(
        args.output or default_output,
        args.source,
        args.mappings,
        args.notices_only,
        args.expanded,
    )
