"""Offline editorial checks for the pinned OpenITI text."""

import hashlib
import re
from collections import Counter
from itertools import accumulate

from mufradat import (
    fragments,
    hamza_key,
    quotation_search,
    quote_key,
    spelling,
    spellings,
)


def body(entry):
    return ' '.join(entry['paragraphs'])[len(entry['headword']) :]


def echoes_heading(entry):
    title = spelling(entry['headword'].split()[0])
    strong = re.sub('[اوي]', '', title)
    tokens = re.findall('[ء-ي]+', spelling(body(entry)))[:12]

    return any(
        title in word or len(strong) >= 2 and strong in re.sub('[اوي]', '', word)
        for word in tokens
    )


def differs_at_opening(entry):
    words = re.findall('[ء-ي]+', body(entry))
    first = next(
        (w for w in words if w not in ('أصل', 'يقال', 'اصل')), ''
    ).removeprefix('ال')
    title = entry['headword']
    differences = [(a, b) for a, b in zip(title, first) if a != b]

    return (
        len(title) == len(first) >= 2
        and len(differences) == 1
        and not all(c in 'اىويءأإؤئآ' for c in differences[0])
    )


def internal_heading(text, chapter):
    labels = re.findall(r'\n# ([ء-ي]{1,7} (?:، و[ء-ي]+ )?):', text)
    ordinary = r'و?ال(?:أول|ثاني|ثالث|رابع|خامس|سادس)ة?|أحدهما|وقوله|قيل'

    return any(
        not re.fullmatch('وقوله' if chapter else ordinary, label.strip())
        for label in labels
    )


def initial_flags(entries):
    counts = Counter(e['headword'] for e in entries.values())

    def flags(entry):
        title = entry['headword']
        text = ' '.join(entry['paragraphs'])
        chapter = re.search(r'= كتاب [ء-ي]+ =|(?:^| )كتاب [ء-ي]+$', text)
        checks = {
            'interior chapter': chapter and chapter.end() != len(text),
            'internal heading': internal_heading(
                entry['raw'], chapter and chapter.end() == len(text)
            ),
            'opening': not echoes_heading(entry),
            'consonant mismatch': differs_at_opening(entry),
            'duplicate': counts[title] > 1,
            'colonless': not text.startswith(title + ' :'),
        }

        return {name for name, value in checks.items() if value}

    return {i: flags(e) for i, e in entries.items()}


REFERENCES = {
    'Shia002552': '124d12f55cb154a243994e578f1fcb3262a0315aec10a17119ad7c2da7cd2f61',
    'Masaha003644': '12f75ce8f0257f504a7c8a551ae20dbc3600b5b094bdd10d0577427b057a2239',
}


def read_references(directory):
    def read(name, expected):
        data = (directory / f'muf-{name}.ara').read_bytes()

        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'{name} checksum mismatch')

        return data.decode()

    return tuple(read(name, digest) for name, digest in REFERENCES.items())


def plain(text):
    return ' '.join(
        re.findall(
            '[ء-غف-ي]+', text.replace('ـ', '').translate(str.maketrans('أإآى', 'اااي'))
        )
    )


def compact(text):
    return plain(re.sub(r'ms\d+|PageV\d+P\d+', ' ', text)).replace(' ', '')


def standard(text):
    return compact(text).replace('شيء', 'شئ')


EDITORIAL = r'مقدمة المحقق|الطبعة|دار النشر|حقوق الطبع|تعليق المحقق|قال المحقق|نسخة|الهامش|المخطوط|طبع في|انظر ص|المراجع\b|الناشر\b|المحقق\b|حاشية\b|تخريج\b|المؤلف\b'
ARTIFACT = r'[_~0-9]'


def context_key(text):
    return compact(re.sub(r'@Q[BE]@|\[[^]]{0,50}\]', ' ', text))


POEM = re.compile(r'الشاعر :\n# \( ([^%()@\n]+) % %')


class Comparison:
    def __init__(self, shia, masaha):
        self.lines = shia.splitlines()
        self.text = compact(shia)
        self.quotations = {compact(t) for t in re.findall(r'\(([^()]+)\)', shia)}
        self.citations = [
            (
                context_key(masaha[m.start() - 200 : m.start()]),
                context_key(masaha[m.end() : m.end() + 80]),
                m[1],
            )
            for m in re.finditer(r'\[[ء-ي ]+/\s*(\d+)\]', masaha)
        ]
        tokens = plain(re.sub(r'\[[^]]{0,50}\]', ' ', masaha)).split()
        self.parallel = ''.join(tokens)
        self.starts = set(accumulate(map(len, tokens), initial=0))
        self.continuous = standard(shia)
        self.headings = {}

        for match in re.finditer(
            r'^# (?:كتاب [ء-ي]+ )?([ء-ي]+(?: و[ء-ي]+)?)\s*:', shia, re.M
        ):
            line = shia.count('\n', 0, match.start()) + 1
            opening = compact(shia[match.end() : match.end() + 230])
            self.headings.setdefault(plain(match[1]), []).append((line, opening))

    def confirms_poem(self, raw):
        opens, _ = unmatched(raw)

        if not opens:
            return False

        match = POEM.search(raw)

        if not match or opens != [match.start(1) - 2]:
            return False

        poem = compact(match[1])
        following = context_key(raw[match.end() :])[:10]

        return (
            len(following) == 10
            and poem + following in self.parallel
            and any(
                compact(line) == poem and compact(after).startswith(following)
                for line, after in re.findall(
                    r'^# \* ([^*\n]+) \* (.+)$', '\n'.join(self.lines), re.M
                )
            )
        )

    def confirms_boundary(self, raw, index, quotation, verse):
        left = context_key(raw[:index]).removesuffix(quotation)[-10:]
        right = context_key(raw[index:])[:10]

        return any(
            number == verse
            and before.endswith(quotation)
            and (
                (
                    len(left) == 10
                    and before.endswith(left + quotation)
                    and left + quotation in self.text
                )
                or (
                    len(right) == 10
                    and after.startswith(right)
                    and quotation + right in self.text
                )
            )
            for before, after, number in self.citations
        )

    def context(self, entry, pattern):
        text = ' '.join(entry['paragraphs'])
        excerpts = [
            compact(text[max(0, m.start() - 16) : m.end() + 18])
            for m in re.finditer(pattern, text)
        ]

        return bool(excerpts) and all(
            len(t) >= 16 and t in self.text and t in self.parallel for t in excerpts
        )

    def candidates(self, entry):
        return self.headings.get(plain(entry['headword']), ())

    def opening(self, entry):
        start = compact(body(entry))[:14]
        lines = [
            n
            for n, t in self.candidates(entry)
            if len(start) >= 9 and t.startswith(start)
        ]

        return lines[0] if len(lines) == 1 else None

    def inline(self, entry):
        start = standard(body(entry))[:14]

        return (
            len(start) >= 10
            and self.continuous.count(standard(entry['headword']) + start) == 1
        )

    def agrees(self, left, right):
        tail = compact(re.sub(r'= كتاب [ء-ي]+ =\s*$', '', left['raw']))[-12:]
        start = compact(body(right))[:10]

        return (
            len(tail) == 12
            and len(start) == 10
            and sum(
                text.startswith(start)
                and compact(' '.join(self.lines[n - 4 : n - 1])).endswith(tail)
                for n, text in self.candidates(right)
            )
            == 1
        )

    def gap(self, entry, lines):
        line = self.opening(entry)
        following = lines[entry['endLine']].split()

        return bool(
            line
            and len(following) > 1
            and self.lines[line].startswith('# ' + following[1] + ':')
            and compact(self.lines[line - 1]) == compact(entry['raw'])
        )

    def variant(self, entry):
        start = compact(body(entry))[:20]
        matches = self.candidates(entry)

        if len(matches) != 1 or len(start) < 20:
            return False

        differences = [
            j for j, (a, b) in enumerate(zip(start, matches[0][1])) if a != b
        ]

        return (
            len(differences) == 1 and differences[0] < 12 and start not in self.parallel
        )

    def variants(self, entries):
        prefixes = {}

        for i, entry in entries.items():
            text = compact(body(entry))[:22]

            if len(text) == 22:
                prefixes.setdefault(text[11:], []).append((i, text))

        return {
            i
            for j in self.starts
            for i, text in prefixes.get(self.parallel[j + 11 : j + 22], ())
            if sum(a != b for a, b in zip(text, self.parallel[j : j + 22])) == 1
            and text not in self.parallel
        }

    def inflection(self, entry):
        title = entry['headword']
        words = plain(body(entry)).split()
        first = words[0].removeprefix('ال')

        if first.endswith('ة') and first[:2] == title[:2]:
            return compact(body(entry))[:20] in self.parallel

        return (
            title[-1] in 'او'
            and words[0] == title[:-1] + 'ت'
            and any(
                w.startswith('ت' + title[:2]) and w.endswith(('و', 'ي'))
                for w in words[1:5]
            )
        )

    def review(self, entries, lines, initial):
        keys = sorted(entries)
        variants = self.variants(entries)
        splits = {
            k
            for i, j in zip(keys, keys[1:])
            if entries[i]['endLine'] == j and not self.agrees(entries[i], entries[j])
            for k in (i, j)
        }

        def check(i, e):
            found = self.opening(e)
            inline = self.inline(e) if not found or 'duplicate' in initial[i] else False
            end = e['endLine']
            resolved = {
                'opening': found or inline,
                'duplicate': inline
                and sum(
                    t.startswith(standard(body(e))[:9]) for _, t in self.candidates(e)
                )
                == 1,
                'colonless': found
                or (inline and compact(body(e))[:15] in self.parallel),
                'consonant mismatch': found
                and 'consonant mismatch' in initial[i]
                and self.inflection(e),
            }
            new = {
                'no parallel opening': not found and not inline,
                'variant': self.variant(e),
                'parallel variant': i in variants,
                'boundary': end < len(lines)
                and end + 1 not in entries
                and e['raw'].endswith('\n')
                and not self.gap(e, lines),
                'split line': i in splits,
            }

            return {f for f in initial[i] if not resolved.get(f)} | {
                f for f, v in new.items() if v
            }

        return {i: check(i, e) for i, e in entries.items()}


def unmatched(text):
    opens = []
    closes = []
    for mark in re.finditer(r'[()]', text):
        if mark[0] == '(':
            opens.append(mark.start())
        elif opens:
            opens.pop()
        else:
            closes.append(mark.start())

    return opens, closes


def preceding(text, index):
    match = re.search(
        r'@QB@([^@]*)@QE@\s*(?:PageV\d+P\d+\s*)?$', text[:index].replace('~~', ' ')
    )

    return next(fragments(match[0]), '') if match else ''


class QuotationCheck:
    def __init__(self, comparison, words):
        self.comparison = comparison
        self.words = words
        self.searches = [
            quotation_search(words, rule) for rule in (quote_key, hamza_key, None)
        ]

    def lookup(self, text):
        return next((hits for search in self.searches if (hits := search(text))), [])

    def unique_pair(self, text):
        tokens = list(map(hamza_key, text.split()))
        keys = list(self.words)

        return (
            len(tokens) == 2
            and sum(
                tokens[0] in spellings(self.words[x]['arabic'], None)
                and tokens[1] in spellings(self.words[y]['arabic'], None)
                and x.rsplit(':', 1)[0] == y.rsplit(':', 1)[0]
                for x, y in zip(keys, keys[1:])
            )
            == 1
        )

    def closure(self, entry):
        raw = entry['raw']
        markers = ''.join(re.findall('@Q([BE])@', raw))

        if not markers.replace('BE', '') and raw.count('<') == raw.count('>'):
            return 'balanced'

        match = re.search(r'@QB@([^@>]+)>\s*@QB@([^@]+)@QE@', raw)

        if not match or raw.count('>') != 1 or '<' in raw:
            return 'inspect'

        first, second = match[1].strip(), match[2].strip()
        fixed = ''.join(re.findall('@Q([BE])@', raw.replace('>', '@QE@')))

        if (
            not fixed.replace('BE', '')
            and compact(first + second) in self.comparison.text
            and len(self.lookup(first)) == 1
            and self.unique_pair(second)
        ):
            return 'repair'

        return 'inspect'

    def punctuation(self, entry):
        raw = entry['raw']
        opens, closes = unmatched(raw)

        if opens or re.search(r'[\[\]]', raw):
            return 'inspect'

        if not closes:
            return 'balanced'

        texts = [preceding(raw, j) for j in closes]
        parallel = all(compact(t) in self.comparison.quotations for t in texts)
        unique = all(len(self.lookup(t)) == 1 for t in texts)

        if not all(texts) or not (parallel or unique):
            return 'inspect'

        if unique and all(
            compact(t) in self.comparison.quotations
            or self.comparison.confirms_boundary(
                raw, j, compact(t), self.lookup(t)[0][-1].split(':')[1]
            )
            for t, j in zip(texts, closes)
        ):
            return 'repair'

        return 'strict'


CHAPTER = r'(?:=\s+(?:~~)?كتاب\s+(?:~~)?[ء-ي]+\s+(?:~~)?=|# \| كتاب [ء-ي]+)\s*$'


def reading_text(entry, cleanup):
    text = entry['raw']

    if entry['id'] in cleanup['poem']:
        text = close_poem(text)

    if entry['id'] in cleanup['chapter']:
        text = re.sub(CHAPTER, '', text)

    if entry['id'] in cleanup['quotation']:
        text = text.replace('>', '@QE@', 1)

    if entry['id'] in cleanup['punctuation']:
        _, closes = unmatched(text)
        text = ''.join(char for j, char in enumerate(text) if j not in closes)

    if entry['id'] in cleanup['artifact']:
        text = re.sub(r'(?<!\S)[0-9_~](?!\S)', ' ', text)

    return text


def close_poem(raw):
    return POEM.sub(r'الشاعر :\n# ( \1 ) % %', raw, count=1)


def fingerprint(entries, reviewed):
    digest = hashlib.sha256()

    for i, e in sorted(entries.items()):
        digest.update(f'{i}:{e["endLine"]}:{e["headword"]}:{i in reviewed}\n'.encode())
        digest.update(e['raw'].encode())

    return digest.hexdigest()


def build_audit(entries, lines, reviewed, words, references):
    comparison = Comparison(*references)
    checks = comparison.review(entries, lines, initial_flags(entries))
    quotes = QuotationCheck(comparison, words)
    automatic = sorted(entries.keys() - reviewed)

    def evaluate(i):
        entry = entries[i]
        text = ' '.join(entry['paragraphs'])
        poem = comparison.confirms_poem(entry['raw'])
        reading = dict(entry, raw=close_poem(entry['raw'])) if poem else entry
        punctuation = quotes.punctuation(reading)
        quotation = quotes.closure(entry)
        artifact = bool(re.search(ARTIFACT, text))
        alerts = {
            'editorial keyword': re.search(EDITORIAL, text)
            and not comparison.context(entry, EDITORIAL),
            'source artifact': artifact and not comparison.context(entry, ARTIFACT),
            'quotation': quotation == 'inspect',
            'punctuation': punctuation == 'inspect',
        }
        actions = {
            'poem': poem,
            'artifact': artifact and not alerts['source artifact'],
            'quotation': quotation == 'repair',
            'punctuation': punctuation == 'repair',
            'chapter': re.search(CHAPTER, entry['raw'].replace('\n~~', ' ')),
        }

        return (
            sorted(checks[i] | {k for k, v in alerts.items() if v}),
            punctuation == 'strict',
            {k for k, v in actions.items() if v},
        )

    results = {entries[i]['id']: evaluate(i) for i in automatic}

    return dict(
        source=fingerprint(entries, reviewed),
        references=REFERENCES,
        automatic=len(automatic),
        review={key: issues for key, (issues, _, _) in results.items() if issues},
        additional=[
            key for key, (issues, strict, _) in results.items() if strict and not issues
        ],
        cleanup={
            action: [
                key
                for key, (issues, strict, actions) in results.items()
                if not issues and not strict and action in actions
            ]
            for action in ('chapter', 'artifact', 'punctuation', 'quotation', 'poem')
        },
    )
