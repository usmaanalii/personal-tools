"""Import reviewed and automatic entries from the pinned, cleaned OpenITI text."""

import argparse
import hashlib
import json
import re
from pathlib import Path

from lexicon import coverage, load_inventory
from mufradat import add_mentions, boundaries, build_index, paragraphs
from mufradat_editorial import build_audit, fingerprint, read_references, reading_text

ASSETS = Path(__file__).resolve().parents[2]
SOURCE_ID = '0502RaghibIsbahani.Mufradat.JK001150-ara1'
COMMIT = '6290621b58e063ed1aa47ffd0a6fc1630191e7cb'
SOURCE_SHA256 = '925bfcafa3cfe5ec467f7ac8c2b13228f8c34fc725b792c2d27e077fc17a88f9'
SOURCE_URL = f'https://github.com/OpenITI/0525AH/blob/{COMMIT}/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/{SOURCE_ID}'
NOTICE = f'Al-Raghib al-Isbahani, المفردات في غريب القرآن. OpenITI: {SOURCE_ID}\n{SOURCE_URL}\nCommit: {COMMIT}\nCC BY-NC-SA 4.0: https://creativecommons.org/licenses/by-nc-sa/4.0/\nAdaptation: reviewed ranges and mappings. Expanded builds include automatically extracted articles and candidate matches.\nNo English translation. Non-commercial use; attribute and share adaptations under the same licence.\n'


def boundary(line, headword, opening=None):
    if opening:
        return opening.startswith(f'# {headword} ') and line.rstrip('\r\n') == opening

    return line.startswith(f'# {headword} :')


def extract(lines, reviewed):
    start, end = reviewed['start'], reviewed['end']
    if not (1 <= start <= end <= len(lines)):
        raise ValueError('Entry boundary mismatch')

    next_headword = reviewed['next']
    if next_headword is None:
        next_boundary = end == len(lines)
    else:
        next_boundary = end < len(lines) and boundary(
            lines[end],
            next_headword,
            reviewed.get('nextOpening'),
        )

    if (
        not boundary(lines[start - 1], reviewed['headword'], reviewed.get('opening'))
        or not next_boundary
    ):
        raise ValueError('Entry boundary mismatch')

    raw = ''.join(lines[start - 1 : end])
    return article(lines, start, end, reviewed['headword'], raw)


def article(lines, start, end, headword, raw, offset=0):
    prefix = ''.join(lines[: start - 1]) + lines[start - 1][:offset]
    inherited_page = re.findall(r'PageV\d+P\d+', prefix)[-1:]
    pages = list(dict.fromkeys(inherited_page + re.findall(r'PageV\d+P\d+', raw)))

    return dict(
        id=f'jk-l{start}',
        headword=headword,
        startLine=start,
        endLine=end,
        pages=pages,
        raw=raw,
        paragraphs=paragraphs(raw),
        sourceUrl=f'{SOURCE_URL}#L{start}-L{end}',
    )


def automatic_articles(lines):
    starts = [*boundaries(lines), (len(lines), 0, '', False)]
    for (first, offset, word, accepted), (last, split, _, _) in zip(starts, starts[1:]):
        if not accepted:
            continue

        text = ''.join(lines[first:last])[offset:]
        extra = lines[last][:split] if split else ''
        yield article(lines, first + 1, last + bool(split), word, text + extra, offset)


def release_audit(entries, reviewed, inventory):
    data = (ASSETS / 'data/mufradat/editorial.json').read_bytes()

    if (
        hashlib.sha256(data).hexdigest()
        != 'd733b04f1e0361e2183e389136b16c3a4efb4d7164da3cc3fa3dd0dc6de35898'
    ):
        raise ValueError('Editorial audit checksum mismatch')

    report = json.loads(data)

    if (
        report['source'] != fingerprint(entries, reviewed)
        or report['corpus'] != inventory['corpusSha256']
    ):
        raise ValueError('Editorial audit inputs changed')

    return report


def write_candidates(directory, entries, mappings):
    (directory / 'entries').mkdir(parents=True, exist_ok=True)
    (directory / 'index.json').write_text(
        json.dumps(mappings, ensure_ascii=False, sort_keys=True)
    )

    for entry in entries:
        (directory / 'entries' / f'{entry["id"]}.json').write_text(
            json.dumps(entry, ensure_ascii=False, sort_keys=True)
        )


def prepare_release(entries, inventory, mappings, audit, candidates):
    held = set(audit['review']).union(audit['additional'])
    originals = {entry['id']: entry['raw'] for entry in entries}

    def reading(entry):
        text = reading_text(entry, audit['cleanup'])

        return dict(entry, raw=text, paragraphs=paragraphs(text))

    readings = list(map(reading, entries))
    index = build_index(readings, inventory, mappings)
    add_mentions(readings, inventory, index)
    articles = [dict(e, raw=originals[e['id']]) for e in readings]

    if candidates:
        write_candidates(candidates, articles, index)

    # An empty lemma list prevents a withheld lemma from falling back to a different root article.
    filtered = {
        group: {
            key: [item for item in values if item not in held]
            for key, values in index[group].items()
        }
        for group in ('roots', 'lemmas')
    }

    return [e for e in articles if e['id'] not in held], filtered


def generate(
    output, source, mapping_file, expanded=False, audit_from=None, candidates=None
):
    data = source.read_bytes()
    source_sha256 = hashlib.sha256(data).hexdigest()
    if source_sha256 != SOURCE_SHA256:
        raise ValueError('Source checksum mismatch')

    lines = data.decode('utf8').splitlines(keepends=True)
    baseline = json.loads(mapping_file.read_text())
    mappings = baseline

    if expanded:
        addition = json.loads(
            (ASSETS / 'data/mufradat/expanded-mappings.json').read_text()
        )
        mappings = dict(
            entries=baseline['entries'] + addition['entries'],
            roots=addition['roots'] | baseline['roots'],
            lemmas=addition['lemmas'] | baseline['lemmas'],
        )

    reviewed = sorted(mappings['entries'], key=lambda entry: entry['start'])
    if any(
        first['end'] >= second['start'] for first, second in zip(reviewed, reviewed[1:])
    ):
        raise ValueError('Overlapping entry ranges')
    entries = [extract(lines, entry) for entry in reviewed]
    ids = {entry['id'] for entry in entries}
    references = [
        entry_id
        for group in ('roots', 'lemmas')
        for matches in mappings[group].values()
        for entry_id in matches
    ]
    if any(entry_id not in ids for entry_id in references):
        raise ValueError('Mapping references an absent entry')

    if expanded:
        by_id = {entry['id']: entry for entry in automatic_articles(lines)}
        entries = list((by_id | {entry['id']: entry for entry in entries}).values())
        inventory = load_inventory(include_words=True)
        spans = {e['startLine']: e for e in entries}
        inspected = {e['start'] for e in reviewed}

    if audit_from:
        report = build_audit(
            spans,
            lines,
            inspected,
            inventory['morphology'],
            read_references(audit_from),
        )
        report['corpus'] = inventory['corpusSha256']
        output.mkdir(parents=True, exist_ok=True)
        (output / 'editorial.json').write_text(
            json.dumps(report, indent=2, sort_keys=True) + '\n'
        )
        return

    if expanded:
        audit = release_audit(spans, inspected, inventory)
        entries, mappings = prepare_release(
            entries, inventory, mappings, audit, candidates
        )
        ids = {entry['id'] for entry in entries}

    entries_directory = output / 'entries'
    entries_directory.mkdir(parents=True, exist_ok=True)

    for path in entries_directory.glob('jk-l*.json'):
        if path.stem not in ids:
            path.unlink()

    payloads = {f'entries/{entry["id"]}.json': entry for entry in entries}
    payloads['index.json'] = dict(roots=mappings['roots'], lemmas=mappings['lemmas'])
    encoded = {
        name: (json.dumps(value, ensure_ascii=False, sort_keys=True) + '\n').encode()
        for name, value in payloads.items()
    }
    encoded['NOTICE.txt'] = NOTICE.encode()
    if expanded:
        encoded['coverage.json'] = (
            json.dumps(
                coverage(inventory, baseline, mappings),
                ensure_ascii=False,
                sort_keys=True,
            )
            + '\n'
        ).encode()

    for name, value in encoded.items():
        (output / name).write_bytes(value)

    manifest = dict(
        sourceId=SOURCE_ID,
        commit=COMMIT,
        sourceSha256=source_sha256,
        licence='CC BY-NC-SA 4.0',
        files={
            name: hashlib.sha256(value).hexdigest() for name, value in encoded.items()
        },
    )
    (output / 'manifest.json').write_text(json.dumps(manifest, sort_keys=True) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--notices-only', action='store_true')
    parser.add_argument('--expanded', action='store_true')
    parser.add_argument('--audit-from', type=Path)
    parser.add_argument('--candidate-output', type=Path)
    parser.add_argument(
        '--source', type=Path, default=ASSETS / 'data/mufradat/source' / SOURCE_ID
    )
    parser.add_argument(
        '--mappings', type=Path, default=ASSETS / 'data/mufradat/mappings.json'
    )
    args = parser.parse_args()
    if args.audit_from and (not args.output or args.notices_only):
        parser.error('--audit-from needs a separate --output directory')
    default_output = (
        Path.cwd() / 'public/quran-mufradat'
        if args.notices_only
        else ASSETS.parent / 'mufradat-data'
    )
    output = args.output or default_output
    if args.candidate_output and (
        not args.expanded
        or args.notices_only
        or args.audit_from
        or args.candidate_output.resolve().is_relative_to(output.resolve())
        or args.candidate_output.resolve().is_relative_to(default_output.resolve())
    ):
        parser.error(
            'Use --expanded with a separate candidate directory outside the release'
        )

    if args.notices_only:
        if output.exists() and any(
            path.name != 'NOTICE.txt' for path in output.iterdir()
        ):
            raise ValueError(
                'Move reference assets out of the browser notices directory'
            )
        output.mkdir(parents=True, exist_ok=True)
        (output / 'NOTICE.txt').write_text(NOTICE)
    else:
        generate(
            output,
            args.source,
            args.mappings,
            args.expanded or args.audit_from,
            args.audit_from,
            args.candidate_output,
        )
