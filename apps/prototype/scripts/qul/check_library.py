"""Integration checks for the private QUL browser bundles."""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from explorer import DOWNLOADS
from library import prepare_library


class Library(unittest.TestCase):
    def test_includes_phrase_locations_and_counts_for_mutashabihat(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {73})

            phrase = json.loads((output / '73/2.json').read_text())['2:23'][0]
            self.assertEqual(phrase['id'], 50)
            self.assertEqual(phrase['count'], 71)
            self.assertEqual(phrase['ayah']['2:23'], [[15, 17]])

    def test_ignores_unassigned_recordings_without_inventing_a_surah(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {343})

            self.assertEqual(len(list((output / '343').glob('*.json'))), 114)
            self.assertEqual(
                json.loads((output / '343/1.json').read_text())['1']['surah_number'], 1
            )

    def test_includes_topics_and_reports_available_pages_for_sparse_collections(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {45, 592})

            self.assertIn(
                'Allah', json.loads((output / '45/2.json').read_text())['2:7']
            )
            self.assertEqual(
                json.loads((output / '592/pages.json').read_text()), list(range(2, 115))
            )

    def test_imports_the_matching_browser_copies_of_ibn_uthaymeen(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {486})

            chapter = json.loads((output / '486/2.json').read_text())
            self.assertIn('ثم قال تعالى', chapter['2:120']['text'])

    def test_keeps_the_full_surah_track_and_its_separate_aayah_timestamps(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {406, 114})

            tracks = json.loads((output / '406/1.json').read_text())
            self.assertTrue(tracks['1']['audio_url'].endswith('/001.mp3'))
            self.assertEqual(tracks['1:2']['timestamp_from'], 7440)
            self.assertEqual(tracks['1:2']['segments'][0][1], 7900)
            self.assertEqual(
                json.loads((output / '114/1.json').read_text())['1:2']['ayah_number'], 2
            )

    def test_prepares_a_hafs_font_and_a_juz_heading_for_preview(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {245, 594})

            sample = json.loads((output / '245/1.json').read_text())['1']
            self.assertTrue(
                (output / '245' / sample['font']).read_bytes().startswith(b'wOF2')
            )
            self.assertIn(
                '<svg', json.loads((output / '594/1.json').read_text())['1']['svg']
            )

    def test_keeps_warsh_numbering_and_separate_layout_pages(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {581, 15, 569})

            self.assertIn(
                'حَمْد', json.loads((output / '581/1.json').read_text())['1:1']['text']
            )
            self.assertEqual(
                json.loads((output / '15/1.json').read_text())['1'][0]['line_number'], 1
            )
            self.assertIn(
                '<svg', json.loads((output / '569/1.json').read_text())['1']['svg']
            )

    def test_indexes_word_transliteration_and_grammar_alongside_verse_and_surah_data(
        self,
    ):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(
                DOWNLOADS / 'library-input', output, {71, 482, 77, 68, 3, 62}
            )

            def chapter(number, surah=1):
                return json.loads((output / str(number) / f'{surah}.json').read_text())

            self.assertEqual(chapter(71)['1:1:1'], "bis'mi")
            self.assertIn('سمو', chapter(482)['1:1'])
            self.assertIn('سْمِ', chapter(77)['1:1:1'])
            self.assertEqual(chapter(68, 2)['2:142']['juz_number'], 2)
            self.assertEqual(chapter(3)['1']['surah_name'], 'Al-Fatihah')
            self.assertIn('Warning', chapter(62, 2)['2:7']['theme'])

    def test_includes_pickthall_text_in_the_matching_chapter(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {145})

            chapter = json.loads((output / '145/2.json').read_text())
            self.assertIn('the Jews', chapter['2:120']['t'])

    def test_reads_arabic_mukhtasar_by_aayah_from_the_verified_bundle(self):
        with TemporaryDirectory() as folder:
            output = Path(folder)

            prepare_library(DOWNLOADS / 'library-input', output, {251})

            self.assertEqual(json.loads((output / 'index.json').read_text()), [251])
            records = json.loads((output / '251/1.json').read_text())
            self.assertIn('باسم الله', records['1:1']['text'])


if __name__ == '__main__':
    unittest.main()
