"""Generate or check the schema reference from the repository's local Supabase."""

import argparse
import html
import json
import subprocess
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zlib import crc32

SCRIPT = Path(__file__).resolve()
ROOT = SCRIPT.parents[2]
OUTPUT = ROOT / 'docs/database/schema.md'
IMAGE = OUTPUT.with_name('relationships.png')
MERMAID_VERSION = '11.12.0'
IMAGE_SCALE = '2'
PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'
PNG_END = bytes.fromhex('0000000049454e44ae426082')
MERMAID_CONFIG = json.dumps(
    {
        'deterministicIds': True,
        'deterministicIDSeed': 'database-relationships',
        'flowchart': {'htmlLabels': False},
    }
)
RELATION_KINDS = {
    'r': 'Table',
    'p': 'Partitioned table',
    'v': 'View',
    'm': 'Materialised view',
    'f': 'Foreign table',
}


def read_catalog():
    # Supabase CLI defaults the project ID to the checkout directory name.
    # Connect to loopback inside that container and ignore inherited libpq settings.
    with SCRIPT.with_name('catalog.sql').open('rb') as query:
        result = subprocess.run(
            [
                'docker',
                'exec',
                '-i',
                f'supabase_db_{ROOT.name}',
                'sh',
                '-c',
                'exec env -i PATH="$PATH" PGPASSWORD="$POSTGRES_PASSWORD" '
                'psql -XqwAt -h 127.0.0.1 '
                '-U postgres -d postgres -v ON_ERROR_STOP=1',
            ],
            stdin=query,
            stdout=subprocess.PIPE,
            check=True,
            encoding='utf-8',
        )
    return json.loads(result.stdout)


def cell(value):
    if value is None:
        return '—'
    if isinstance(value, bool):
        return 'Yes' if value else 'No'
    escaped = html.escape(str(value)).replace('|', '&#124;')
    return '<code>' + '<br>'.join(escaped.splitlines()) + '</code>'


def table(headings, rows):
    yield '| ' + ' | '.join(headings) + ' |'
    yield '| ' + ' | '.join('---' for _ in headings) + ' |'
    for row in rows:
        yield '| ' + ' | '.join(map(cell, row)) + ' |'
    yield ''


def mermaid_label(value):
    return ''.join(
        f'#{ord(character)};'
        if character in '"#&<>|\\`' or ord(character) < 32
        else character
        for character in value
    )


def mermaid_lines(relationships):
    names = sorted(
        {name for source, target, _ in relationships for name in (source, target)}
    )
    node_ids = {name: f'relation_{index}' for index, name in enumerate(names)}
    yield 'flowchart TB'
    for name in names:
        yield f'  {node_ids[name]}["{mermaid_label(name)}"]'
    for source, target, constraint in relationships:
        yield f'  {node_ids[source]} -->|"{mermaid_label(constraint)}"| {node_ids[target]}'


def render_relationships(relationships, diagram):
    yield 'Arrows point from the referencing relation to its target.'
    yield ''
    yield '![Foreign key diagram. The table below lists each relationship.](relationships.png)'
    yield ''
    yield '<details>'
    yield '<summary>Mermaid diagram source</summary>'
    yield ''
    yield '```mermaid'
    yield diagram
    yield '```'
    yield ''
    yield '</details>'
    yield ''
    yield from table(('Referencing relation', 'Target', 'Foreign key'), relationships)


def image_stamp(diagram):
    digest = sha256(
        f'{MERMAID_VERSION}\n{IMAGE_SCALE}\n{MERMAID_CONFIG}\n{diagram}'.encode()
    ).hexdigest()
    # PNG's tEXt chunk stores an ASCII keyword and value before IEND.
    value = f'Mermaid SHA-256\0{digest}'.encode('ascii')
    chunk = b'tEXt' + value
    return len(value).to_bytes(4, 'big') + chunk + crc32(chunk).to_bytes(4, 'big')


def image_is_current(diagram):
    if not diagram:
        return not IMAGE.exists()
    if not IMAGE.is_file():
        return False
    image = IMAGE.read_bytes()
    return image.startswith(PNG_SIGNATURE) and image.endswith(
        image_stamp(diagram) + PNG_END
    )


def render_image(diagram):
    if not diagram:
        IMAGE.unlink(missing_ok=True)
        return
    version = subprocess.check_output(['mmdc', '--version'], text=True).strip()
    if version != MERMAID_VERSION:
        raise SystemExit(
            f'Install Mermaid CLI {MERMAID_VERSION} to regenerate {IMAGE.name}.'
        )
    with TemporaryDirectory() as temp:
        source = Path(temp) / 'relationships.mmd'
        source.write_text(diagram, encoding='utf-8')
        config = source.with_name('mermaid.json')
        config.write_text(MERMAID_CONFIG, encoding='utf-8')
        png = source.with_suffix('.png')
        subprocess.run(
            [
                'mmdc',
                '-i',
                str(source),
                '-o',
                str(png),
                '-c',
                str(config),
                '-b',
                'white',
                '-s',
                IMAGE_SCALE,
            ],
            check=True,
        )
        image = png.read_bytes()
        if not image.startswith(PNG_SIGNATURE) or not image.endswith(PNG_END):
            raise SystemExit('Mermaid CLI did not produce the expected PNG.')
        IMAGE.write_bytes(image[: -len(PNG_END)] + image_stamp(diagram) + PNG_END)


def render(catalog, diagram):
    yield '# Database schema'
    yield ''
    yield 'Generated from local Supabase migrations. See the [database guide](README.md).'
    yield ''
    yield '## Foreign key relationships'
    yield ''
    relations = catalog['relations']
    relationships = catalog['relationships']
    if relationships:
        yield from render_relationships(relationships, diagram)
    else:
        yield 'No foreign keys in scope.'
        yield ''

    for relation in relations:
        name = relation['name']
        yield f'## {cell(name)}'
        yield ''
        yield RELATION_KINDS[relation['kind']]
        yield ''
        yield from table(
            ('Column', 'Type', 'Default or generation', 'Nullable'), relation['columns']
        )
        for heading, columns, key in [
            ('Constraints', ('Name', 'Definition'), 'constraints'),
            ('Indexes', ('Name', 'Definition'), 'indexes'),
        ]:
            if relation[key]:
                yield f'### {heading}'
                yield ''
                yield from table(columns, relation[key])
        yield '### Row level security'
        yield ''
        yield f'Enabled: {cell(relation["rls"])}. Forced for owner: {cell(relation["force_rls"])}.'
        yield ''
        if relation['policies']:
            yield from table(
                ('Policy', 'Mode', 'Command', 'Roles', 'Using', 'With check'),
                (
                    [*row[:3], ', '.join(row[3]), *row[4:]]
                    for row in relation['policies']
                ),
            )
        else:
            yield 'No policies.'
            yield ''

    yield '## Grants'
    yield ''
    yield 'Direct grants to roles other than the object owner, including defaults for PUBLIC.'
    yield ''
    yield from table(
        ('Object kind', 'Object', 'Grantee', 'Grantor', 'Privilege', 'Grantable'),
        catalog['grants'],
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--check', action='store_true', help='Fail if the reference is out of date.'
    )
    args = parser.parse_args()
    catalog = read_catalog()
    relationships = catalog['relationships']
    diagram = '\n'.join(mermaid_lines(relationships)) if relationships else ''
    generated = '\n'.join(render(catalog, diagram)).encode('utf-8')
    image_current = image_is_current(diagram)
    if args.check:
        if (
            not image_current
            or not OUTPUT.is_file()
            or OUTPUT.read_bytes() != generated
        ):
            parser.exit(
                1,
                'Database reference is out of date. Run python3 scripts/database-docs/generate.py.\n',
            )
    else:
        if not image_current:
            try:
                render_image(diagram)
            except FileNotFoundError:
                parser.exit(
                    1,
                    f'Install Mermaid CLI {MERMAID_VERSION} to regenerate {IMAGE.name}.\n',
                )
        OUTPUT.write_bytes(generated)


if __name__ == '__main__':
    main()
