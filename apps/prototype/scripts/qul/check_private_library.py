"""Check private delivery against the installed QUL files."""

import gzip
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from private_library import pack_library


class PrivateLibrary(unittest.TestCase):
    def test_recovers_each_chapter_and_binary_font_by_byte_range(self):
        with TemporaryDirectory() as root:
            source = Path(root) / 'source'
            output = Path(root) / 'output'
            files = {
                'library/index.json': b'[69,238]',
                'library/238/1.woff2': b'font',
                'library/69/1.json': '{"1:1":"بسم"}'.encode(),
                'explorer/1.json': b'{"1:1":{}}',
            }

            for name, data in files.items():
                path = source / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)

            (source / 'library/secret.zip').write_bytes(b'private archive')

            pack_library(source, output, limit=50)

            index = json.loads(gzip.decompress((output / 'index.bin').read_bytes()))
            self.assertEqual(set(index), set(files))
            self.assertGreater(len(list(output.glob('part-*.bin'))), 1)

            for name, (part, start, size) in index.items():
                data = (output / f'part-{part}.bin').read_bytes()[start : start + size]
                decoded = gzip.decompress(data) if name.endswith('.json') else data
                self.assertEqual(decoded, files[name])


if __name__ == '__main__':
    unittest.main()
