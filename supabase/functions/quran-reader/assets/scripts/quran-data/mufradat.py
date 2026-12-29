"""Find lexical boundaries in the pinned OpenITI text."""

import re
from collections import Counter
from itertools import product


def spelling(text):
    return re.sub('[ً-ْـ]', '', text.translate(str.maketrans('أإآٱى', 'ااااي')))


def headings(lines):
    first = next(i for i, line in enumerate(lines) if '= كتاب الألف =' in line)
    candidates = {}

    for i in range(first, len(lines)):
        line = re.sub(r'(?:ms\d+|PageV\d+P\d+) ', '', lines[i])
        match = re.match(r'# ([ء-ي]+(?: و[ء-ي]+)?) :', line)
        chapter = re.search(r'= كتاب [ء-ي]+ = ([ء-ي]+) :', lines[i])

        if chapter:
            candidates[i] = (chapter[1], chapter.start(1))
        elif match and not re.fullmatch(
            'و?ال(أول|ثاني|ثالث|رابع|خامس|سادس)ة?|أحدهما', match[1]
        ):
            candidates[i] = (match[1], 0)
        elif re.match('# [ء-ي]{3} ', line) and spelling(line[2:5]) in spelling(
            line[6:56]
        ):
            candidates[i] = (line[2:5], 0)

    keys = list(candidates)

    for j, i in enumerate(keys):
        word, offset = candidates[i]
        initials = {
            Counter(spelling(candidates[n][0])[0] for n in group).most_common(1)[0][0]
            for group in (keys[max(0, j - 7) : j], keys[j + 1 : j + 8])
            if group
        }
        adjacent = [
            spelling(candidates[n][0])[0] for n in keys[j - 1 : j + 2] if n != i
        ]
        label = spelling(word.removeprefix('و') if word.startswith('وأ') else word)
        if (
            label[0] in initials
            or label.removeprefix('ال')[:1] in initials
            or adjacent == [label[0], label[0]]
        ):
            yield i, offset, word, True
        elif lines[i].startswith('# ' + word + ' : ال') and len(word) <= 4:
            yield i, offset, word, False


def boundaries(lines):
    starts = list(headings(lines))
    inline = [
        (i, match.start(1), match[1])
        for i, line in enumerate(lines)
        for match in re.finditer(r'(?:\. |^~~)([ء-ي]{2,4}) :', line)
        if match.start(1) != 2 or lines[i - 1].rstrip().endswith('.')
    ]
    counts = Counter(item[2] for item in inline)

    for pos, start in enumerate(starts):
        yield start
        i, _, word, _ = start
        end = starts[pos + 1][0] if pos + 1 < len(starts) else len(lines)
        for n, offset, candidate in inline:
            if (
                i < n < end
                and counts[candidate] == 1
                and spelling(candidate)[0] == spelling(word)[0]
            ):
                yield n, offset, candidate, True


def lemma_key(lemma):
    return re.sub(
        '[ً-ْـٓ]', '', lemma.replace('ىٰ', 'ى').replace('ٰ', 'ا').replace('ٱ', 'ا')
    )


def root_key(text):
    return spelling(text).translate(str.maketrans('ءؤئ', 'ااا'))


def rootless_variant(lemma):
    key = lemma_key(lemma)

    if lemma.startswith('آ'):
        return lemma_key('آ' + lemma[2:])

    return key[:-1] + key[-1:].translate(str.maketrans('ىيإ', 'يىأ'))


def build_index(entries, inventory, reviewed):
    headings = {}
    spellings = {}

    for entry in sorted(entries, key=lambda item: item['startLine']):
        word = entry['headword']
        headings.setdefault(word, []).append(entry['id'])

        for title in word.split(' و'):
            spellings.setdefault(title, []).append(entry['id'])

    normal = {}

    for word, ids in headings.items():
        normal.setdefault(root_key(word), []).extend(ids)

    roots = {}
    standalone = {
        e['id']
        for e in entries
        if e['raw'].startswith('# ') and e['headword'].endswith('ا')
    }

    for key in inventory['roots']:
        ids = headings.get(key) or normal.get(key)

        if not ids and len(key) == 3 and key[1] == key[2]:
            ids = normal.get(key[:2])

        if not ids and len(key) == 3 and key.endswith(('ي', 'و')):
            ids = [item for item in normal.get(key[:2] + 'ا', []) if item in standalone]

        if ids:
            roots[key] = ids

    stems = {
        (stem['lemma'], stem['root'])
        for word in inventory['words']
        for stem in word['stems']
        if stem['lemma']
    }
    lemmas = {}

    for lemma, root in sorted(stems):
        key = lemma_key(lemma)

        if root not in roots and key in spellings:
            lemmas[lemma] = spellings[key]
        elif not root and rootless_variant(lemma) in spellings:
            lemmas[lemma] = spellings[rootless_variant(lemma)]
        elif (
            roots.get(root)
            and key in spellings
            and set(roots[root]) < set(spellings[key])
        ):
            lemmas[lemma] = spellings[key]

    for root in inventory['roots']:
        if root not in roots and 'ال' + root in normal:
            roots[root] = normal['ال' + root]

    supported = citation_index(entries, inventory['morphology'])

    for lemma, root in stems:
        if root in supported and root not in roots and lemma not in lemmas:
            lemmas[lemma] = sorted(supported[root])

    return dict(roots=roots | reviewed['roots'], lemmas=lemmas | reviewed['lemmas'])


def fragments(raw):
    text = re.sub(r'~~|ms\d+|PageV\d+P\d+|[|%#]', ' ', raw)

    for match in re.finditer(r'@QB@((?:(?!@QB@).)*?)@QE@|<([^<>]+)>', text, re.S):
        yield ' '.join((match[1] or match[2]).split())


def quote_key(token):
    text = lemma_key(token).replace('ءا', 'ا').replace('واة', 'اة')

    return re.sub('[^ء-غف-ي]', '', spelling(text))


def hamza_key(word):
    return quote_key(word.replace('ـٔ', 'ئ')).translate(str.maketrans('ؤئ', 'ءء'))


def spellings(token, normalize):
    if normalize:
        return (normalize(token),)

    plain = (
        re.sub('[اوي]۟', '', token).replace('ۧ', 'ي').replace('ۦ', 'ي').replace('ۥ', 'و')
    )
    plain = plain.replace('وٰ', 'ا')
    written = re.sub('ء(?=[َُِ])', 'أ', plain)
    return tuple(
        dict.fromkeys(
            hamza_key(value)
            for value in (
                token,
                plain,
                written,
                token.replace('ٰ', ''),
                plain.replace('ٰ', ''),
                written.replace('ٰ', ''),
            )
        )
    )


def quotation_search(words, normalize):
    keys = list(words)
    tokens = [spellings(word['arabic'], normalize) for word in words.values()]
    starts = {}

    for i in range(len(keys) - 2):
        for triple in product(*tokens[i : i + 3]):
            starts.setdefault(triple, []).append(i)

    def search(text):
        needle = list(filter(None, map(normalize or hamza_key, text.split())))

        return [
            keys[i : i + len(needle)]
            for i in starts.get(tuple(needle[:3]), [])
            if i + len(needle) <= len(keys)
            and all(word in tokens[i + j] for j, word in enumerate(needle))
            and keys[i].split(':', 1)[0] == keys[i + len(needle) - 1].split(':', 1)[0]
        ]

    return search


def locate(entries, words):
    searches = [quotation_search(words, rule) for rule in (quote_key, hamza_key, None)]

    for entry in entries:
        for text in fragments(entry['raw']):
            result = next(
                (
                    (level, hits)
                    for level, search in enumerate(searches)
                    if (hits := search(text))
                ),
                None,
            )

            if result and len(result[1]) == 1:
                yield entry, text, result[1][0], result[0]


def derived_titles(root):
    if len(root) != 3:
        return set()

    first, middle, last = root
    titles = {first + middle + 'ا' + last}

    if last in 'وي':
        titles.update([first + middle + 'اء', first + middle + 'ى'])

    if middle in 'وي':
        titles.update([first + 'ا' + last, first + 'ائ' + last])

    return titles


def opening_agrees(entry, root):
    title = entry['headword']
    opening = entry['paragraphs'][0].partition(':')[2].strip()

    return (
        len(root) == len(title) == 3
        and sum(x != y for x, y in zip(root, title)) == 1
        and opening.startswith(root + ' ')
    )


def citation_index(entries, words):
    evidence = {}

    for entry, text, positions, level in locate(entries, words):
        entry.setdefault('quotes', []).append(dict(text=text, positions=positions))

        if level or positions[0].rsplit(':', 1)[0] != positions[-1].rsplit(':', 1)[0]:
            continue

        roots = {
            segment['root']
            for key in positions
            for segment in words[key]['segments']
            if segment['kind'] == 'stem' and segment['root']
        }

        for root in roots:
            if entry['headword'] in derived_titles(root) or opening_agrees(entry, root):
                evidence.setdefault(root, set()).add(entry['id'])

    return evidence


def prose_key(word):
    return (
        lemma_key(re.sub('^آ', 'آ', word).replace('وٰ', 'ا'))
        .replace('ءا', 'آ')
        .replace('ى', 'ي')
    )


def paragraphs(raw):
    unwrapped = re.sub(r'\n~~', ' ', raw)
    clean = [
        re.sub(r'@QB@|@QE@|ms\d+|PageV\d+P\d+|\||%', '', p)
        for p in re.split(r'^# ', unwrapped, flags=re.M)
    ]

    return [' '.join(p.split()) for p in clean if p.strip()]


def prose_locations(entry):
    text = re.sub(
        r'@QB@(?:(?!@QB@).)*?(?:@QE@|(?=@QB@)|$)|<[^<>]+>|\([^()]*%[^()]*\)',
        lambda m: re.sub('[ء-ي]', '_', m[0]),
        entry['raw'],
        flags=re.S,
    )
    locations = {}

    for n, paragraph in enumerate(paragraphs(text)):
        for token in re.finditer('[ء-ي]+', paragraph):
            if n == 0 and token.start() < len(entry['headword']):
                continue
            locations.setdefault(
                prose_key(token[0]),
                dict(word=token[0], paragraph=n, offset=token.start()),
            )

    return locations


PREFIXES = ('', 'ال', 'و', 'وال', 'ف', 'فال', 'بال', 'لل')


def find_mention(stem, locations):
    key = prose_key(stem['lemma'])

    root = stem['root'] or ''

    if (
        len(key) == 2
        and len(root) == 3
        and root[1] == root[2]
        and 'ّ' in stem['lemma']
        and stem['partOfSpeech'] in ('Noun', 'Adjective')
    ):
        return next(
            (
                locations[p + key]
                for p in ('ال', 'وال', 'بال', 'فال', 'لل')
                if p + key in locations
            ),
            None,
        )

    if len(key) < 3:
        return None

    keys = (key, prose_key(stem['lemma'].replace('ٰ', '', 1)))
    prefixes = ('', 'و', 'ف') if stem['partOfSpeech'] == 'Verb' else PREFIXES

    return next(
        (
            locations[p + k]
            for k in keys
            if len(k) >= 3
            for p in prefixes
            if p + k in locations
        ),
        None,
    )


def attested_forms(words):
    owners = {}

    for word in words.values():
        for segment in word['segments']:
            if segment['kind'] != 'stem' or not segment['lemma']:
                continue
            identity = (segment['lemma'], segment['root'], segment['partOfSpeech'])
            owners.setdefault(prose_key(segment['arabic']), set()).add(identity)

    forms = {}

    for text, analyses in owners.items():
        if len(analyses) != 1 or len(text) < 3:
            continue

        identity = next(iter(analyses))
        if identity[2] in ('Noun', 'Adjective'):
            forms.setdefault(identity, []).append(text)

    return forms


def add_mentions(entries, inventory, index):
    forms = attested_forms(inventory['morphology'])
    by_id = {entry['id']: entry for entry in entries}
    locations = {item: prose_locations(entry) for item, entry in by_id.items()}
    stems = {
        (s['lemma'], s['root'], s['partOfSpeech'])
        for word in inventory['morphology'].values()
        for s in word['segments']
        if s['kind'] == 'stem' and s['lemma']
    }

    for entry in entries:
        entry['mentions'] = []

    for lemma, root, pos in sorted(stems):
        stem = dict(lemma=lemma, root=root, partOfSpeech=pos)
        ids = index['lemmas'].get(lemma, index['roots'].get(root, []))

        for item in ids:
            location = find_mention(stem, locations[item])

            alternatives = forms.get((lemma, root, pos), ())
            related = next(
                (
                    locations[item][p + t]
                    for t in alternatives
                    for p in PREFIXES
                    if p + t in locations[item]
                ),
                None,
            )
            hit = location or related

            if hit:
                by_id[item]['mentions'].append(
                    dict(**stem, **hit, kind='lemma' if location else 'related')
                )
