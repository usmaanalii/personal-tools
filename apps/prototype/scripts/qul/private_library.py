"""Pack installed previews for private, range-based Storage reads."""

import gzip
import json
import re
from pathlib import Path

from explorer import DOWNLOADS


def pack_library(source: Path, output: Path, limit=4_000_000):
    output.mkdir(mode=0o700, parents=True)
    index = {}
    part = 0
    block = bytearray()

    for folder in ('explorer', 'library'):
        for path in sorted((source / folder).rglob('*')):
            name = path.relative_to(source).as_posix()
            if not re.fullmatch(
                r'explorer/\d+\.json|library/(index\.json|\d+/(pages\.json|\d+\.(json|woff2|otf|ttf)))',
                name,
            ):
                continue

            raw = path.read_bytes()
            data = (
                gzip.compress(raw, compresslevel=3, mtime=0)
                if path.suffix == '.json'
                else raw
            )
            if block and len(block) + len(data) > limit:
                (output / f'part-{part}.bin').write_bytes(block)
                part += 1
                block = bytearray()

            index[name] = [part, len(block), len(data)]
            block.extend(data)

    (output / f'part-{part}.bin').write_bytes(block)
    (output / 'index.bin').write_bytes(
        gzip.compress(json.dumps(index).encode(), mtime=0)
    )


if __name__ == '__main__':
    pack_library(DOWNLOADS, DOWNLOADS / 'private-v1')
