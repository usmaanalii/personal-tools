"""Audit dictionary associations against the pinned morphology inventory."""

import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path


def load_inventory(include_words=False):
    with tempfile.TemporaryDirectory(prefix='quran-lexicon-') as directory:
        subprocess.run(
            [
                'node',
                str(Path(__file__).with_name('import.mjs')),
                '--output',
                directory,
            ],
            check=True,
            capture_output=True,
        )
        inventory = json.loads((Path(directory) / 'lexicon-inventory.json').read_text())

        if include_words:
            inventory['morphology'] = {
                key: word
                for chapter in range(1, 115)
                for key, word in json.loads(
                    (Path(directory) / 'morphology' / f'{chapter}.json').read_text()
                )['words'].items()
            }

        return inventory


def coverage(inventory, baseline, expanded):
    def associated(word, index):
        return any(
            index['lemmas'].get(stem['lemma'], index['roots'].get(stem['root'], []))
            for stem in word['stems']
        )

    def counts(words, index):
        roots = {
            stem['root'] for word in words for stem in word['stems'] if stem['root']
        }
        lemmas = {
            stem['lemma'] for word in words for stem in word['stems'] if stem['lemma']
        }

        return {
            'words': len(words),
            'matchedWords': sum(associated(word, index) for word in words),
            'roots': len(roots),
            'mappedRoots': sum(bool(index['roots'].get(root)) for root in roots),
            'lemmas': len(lemmas),
            'mappedLemmas': sum(bool(index['lemmas'].get(lemma)) for lemma in lemmas),
        }

    verified = [word for word in inventory['words'] if word['verified']]
    baqarah = [word for word in verified if word['chapter'] == 2]

    def outcomes(index):
        return {
            'sourceOnly': counts(inventory['words'], index),
            'verified': counts(verified, index),
            'baqarah': counts(baqarah, index),
        }

    def keys(group):
        return {
            'mapped': [key for key in inventory[group] if expanded[group].get(key)],
            'unresolved': [
                {'key': key, 'reason': 'no-verified-source-association'}
                for key in inventory[group]
                if not expanded[group].get(key)
            ],
        }

    def association(word):
        if associated(word, expanded):
            return 'source-associated'

        if any(stem['root'] or stem['lemma'] for stem in word['stems']):
            return 'unresolved'

        return 'no-key'

    stems = [stem for word in inventory['words'] for stem in word['stems']]

    return {
        'version': 1,
        'corpusSha256': inventory['corpusSha256'],
        'referenceSha256': inventory['referenceSha256'],
        'inventory': {
            'words': len(inventory['words']),
            'roots': len(inventory['roots']),
            'lemmas': len(inventory['lemmas']),
            'rootlessStems': sum(not stem['root'] for stem in stems),
            'keylessStems': sum(
                not stem['root'] and not stem['lemma'] for stem in stems
            ),
        },
        'baseline': outcomes(baseline),
        'expanded': outcomes(expanded),
        'roots': keys('roots'),
        'lemmas': keys('lemmas'),
        'wordAudit': {
            word['key']: {
                'verified': word['verified'],
                'association': association(word),
            }
            for word in inventory['words']
        },
    }


def overlap(records):
    counts = dict.fromkeys(('both', 'laneOnly', 'mufradatOnly', 'neither'), 0)
    categories = {
        (True, True): 'both',
        (True, False): 'laneOnly',
        (False, True): 'mufradatOnly',
        (False, False): 'neither',
    }
    for word in records:
        sources = (
            word['lane'] == 'source-associated',
            word['mufradat'] == 'source-associated',
        )
        counts[categories[sources]] += 1

    return dict(words=sum(counts.values()), **counts)


def compare_reports(lane_path, mufradat_path):
    lane_bytes = lane_path.read_bytes()
    mufradat_bytes = mufradat_path.read_bytes()
    lane = json.loads(lane_bytes.decode('utf-8'))
    mufradat = json.loads(mufradat_bytes.decode('utf-8'))
    shared_fields = ('corpusSha256', 'referenceSha256', 'inventory')
    lane_audit = lane['wordAudit']
    mufradat_audit = mufradat['wordAudit']

    if (
        any(lane[key] != mufradat[key] for key in shared_fields)
        or lane_audit.keys() != mufradat_audit.keys()
    ):
        raise ValueError('Dictionary reports must use the same occurrence inventory')

    if any(
        word['verified'] != mufradat_audit[key]['verified']
        for key, word in lane_audit.items()
    ):
        raise ValueError('Dictionary occurrence verification differs')

    words = {
        key: dict(
            verified=word['verified'],
            lane=word['association'],
            mufradat=mufradat_audit[key]['association'],
        )
        for key, word in lane_audit.items()
    }

    return dict(
        version=1,
        corpusSha256=lane['corpusSha256'],
        referenceSha256=lane['referenceSha256'],
        reports=dict(
            laneSha256=hashlib.sha256(lane_bytes).hexdigest(),
            mufradatSha256=hashlib.sha256(mufradat_bytes).hexdigest(),
        ),
        source=overlap(words.values()),
        verified=overlap(word for word in words.values() if word['verified']),
        baqarah=overlap(
            word
            for key, word in words.items()
            if word['verified'] and key.startswith('2:')
        ),
        words=words,
    )


if __name__ == '__main__':
    parser = argparse.ArgumentParser(
        description='Compare source-associated dictionary coverage; this is not live production verification.'
    )
    parser.add_argument('--lane', type=Path, required=True)
    parser.add_argument('--mufradat', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()

    report = compare_reports(args.lane, args.mufradat)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, sort_keys=True) + '\n'
    )
