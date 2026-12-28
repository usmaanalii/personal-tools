import json
import unittest
from unittest.mock import patch

import preview


class ExplorerPreview(unittest.TestCase):
    def test_returns_only_arabic_and_english_metadata_without_credentials(self):
        def respond(url, headers=None, data=None):
            if url.endswith('/token'):
                return b'{"access_token":"private-token"}'

            path = url.split('/v4/')[1].split('?')[0]
            if path == 'resources/tafsirs':
                return json.dumps(
                    {
                        'tafsirs': [
                            {'id': 1, 'language_name': 'arabic', 'name': 'Arabic work'},
                            {
                                'id': 2,
                                'language_name': 'english',
                                'name': 'English work',
                            },
                            {'id': 3, 'language_name': 'urdu', 'name': 'Excluded'},
                        ]
                    }
                ).encode()
            if path == 'audio/qaris':
                return b'[{"id":67,"section_id":4,"name":"Mixed"},{"id":7,"section_id":1,"name":"Reader"}]'
            if path == 'mushafs':
                return b'{"mushafs":[{"id":1,"name":"QCF","font":"v2"}]}'
            if path == 'resources/recitations':
                return b'{"recitations":[{"id":7,"reciter_name":"Reader","style":"Murattal"}]}'
            if path == 'resources/chapter_reciters':
                return b'{"reciters":[{"id":7,"name":"Reader","style":{"name":"Murattal"}}]}'
            return json.dumps({path.split('/')[-1]: []}).encode()

        with patch.object(preview, 'read', side_effect=respond):
            assets = preview.load_explorer('private-client', 'private-secret')

        media, body = assets['quran-com-content-explorer/sources.json']
        self.assertEqual(media, 'application/json')
        self.assertEqual(
            json.loads(body),
            [
                {
                    'group': 'Tafsir',
                    'id': 1,
                    'language': 'Arabic',
                    'name': 'Arabic work',
                },
                {
                    'group': 'Tafsir',
                    'id': 2,
                    'language': 'English',
                    'name': 'English work',
                },
                {
                    'group': 'Mushafs',
                    'id': 1,
                    'language': 'Arabic',
                    'name': 'QCF',
                    'detail': 'v2',
                },
                {
                    'group': 'Aayah recitations',
                    'id': 7,
                    'language': 'Arabic',
                    'name': 'Reader',
                    'detail': 'Murattal',
                },
                {
                    'group': 'Chapter reciters',
                    'id': 7,
                    'language': 'Arabic',
                    'name': 'Reader',
                    'detail': 'Murattal',
                },
                {
                    'group': 'Qaris',
                    'id': 7,
                    'language': 'Arabic',
                    'name': 'Reader',
                    'detail': '',
                },
            ],
        )
