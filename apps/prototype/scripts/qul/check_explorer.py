"""Run against the signed-in QUL bundle in data/qul/downloads."""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from explorer import prepare


class ExplorerBundle(unittest.TestCase):
    def test_groups_the_verified_word_and_aayah_records_in_their_surah(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare(output)

            chapter = json.loads((output / '2.json').read_text())
            verse = chapter['2:120']
            self.assertEqual(verse['roots']['2:120:2'], 'ر ض و')
            self.assertEqual(verse['lemmas']['2:120:2'], 'رَّضِىَ')
            self.assertEqual(verse['audio']['segments'][1], [2, 2520, 3520])
            self.assertIn('the Jews', verse['translation'])
            self.assertEqual(chapter['2:4']['commentary'], chapter['2:3']['commentary'])
            self.assertEqual(chapter['2:4']['commentaryKey'], '2:3')
            self.assertEqual(chapter['2:122']['similar'][0]['matched_ayah_key'], '2:47')
            self.assertIn('Allah', chapter['2:7']['topics'])
            self.assertEqual(chapter['2:142']['juz'], 2)
            self.assertTrue(verse['sync'])
            self.assertIsNone(chapter['2:275']['lemmas'])
            self.assertFalse(
                json.loads((output / '20.json').read_text())['20:11']['sync']
            )
            self.assertEqual(len(chapter), 286)
            self.assertEqual(len(list(output.glob('*.json'))), 114)


if __name__ == '__main__':
    unittest.main()
