"""Serve the local build and keep authorised Quran Foundation assets in memory."""

import base64
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

PREFIX = '/personal-tools/'
DIST = Path(__file__).resolve().parents[2] / 'dist'


def read(url, headers=None, data=None):
    request = Request(
        url,
        data=data,
        headers={'User-Agent': 'PersonalTools-Mushaf-Preview/1.0', **(headers or {})},
    )
    with urlopen(request, timeout=25) as response:
        return response.read()


def get_headers(client, secret, scope):
    basic = base64.b64encode(f'{client}:{secret}'.encode()).decode()
    authorization = json.loads(
        read(
            'https://oauth2.quran.foundation/oauth2/token',
            {
                'Authorization': f'Basic {basic}',
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            urlencode({'grant_type': 'client_credentials', 'scope': scope}).encode(),
        )
    )
    return {'x-client-id': client, 'x-auth-token': authorization['access_token']}


def load_explorer(client, secret):
    headers = get_headers(client, secret, 'content')

    def catalogue(path):
        return json.loads(
            read('https://apis.quran.foundation/content/api/v4/' + path, headers)
        )

    def works(group, collection):
        for row in catalogue('resources/' + collection + '?language=ar')[collection]:
            if row['language_name'] not in ('english', 'arabic'):
                continue
            title = row.get('translated_name', {})
            name = (
                title.get('name') if row['language_name'] == 'arabic' else row['name']
            )
            yield {
                'id': row['id'],
                'group': group,
                'name': name or row['name'],
                'language': row['language_name'].title(),
            }

    def arabic(group, row, detail):
        return {
            'group': group,
            'id': row['id'],
            'language': 'Arabic',
            'name': row.get('reciter_name') or row['name'],
            'detail': detail or '',
        }

    rows = [
        *works('Translations and transliteration', 'translations'),
        *works('Tafsir', 'tafsirs'),
        *works('Word meanings', 'word_by_word_translations'),
        *works('Chapter introductions', 'chapter_infos'),
        *works('Verse media', 'verse_media'),
        *(
            arabic('Mushafs', row, row['font'])
            for row in catalogue('mushafs')['mushafs']
        ),
        *(
            arabic('Aayah recitations', row, row['style'])
            for row in catalogue('resources/recitations')['recitations']
        ),
        *(
            arabic('Chapter reciters', row, (row.get('style') or {}).get('name'))
            for row in catalogue('resources/chapter_reciters')['reciters']
        ),
        *(
            arabic('Qaris', row, row.get('arabic_name'))
            for row in catalogue('audio/qaris')
            if row.get('section_id') in (1, 2, 3)
        ),
    ]
    return {
        'quran-com-content-explorer/sources.json': (
            'application/json',
            json.dumps(rows).encode(),
        )
    }


def load_assets(client, secret):
    headers = get_headers(client, secret, 'content.quran.read')
    query = urlencode(
        {
            'mushaf': 1,
            'words': 'true',
            'word_fields': 'code_v2,text_qpc_hafs,page_number,line_number',
            'per_page': 50,
            'page': 1,
        }
    )

    with ThreadPoolExecutor(2) as pool:
        page = pool.submit(
            read,
            f'https://apis.quran.foundation/content/api/v4/verses/by_page/1?{query}',
            headers,
        )
        font = pool.submit(
            read, 'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p1.woff2'
        )
        return {
            'mushaf-reader/page-1.json': ('application/json', page.result()),
            'mushaf-reader/page-1.woff2': ('font/woff2', font.result()),
        }


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, assets):
        self.assets = assets
        super().__init__(*args, directory=DIST)

    def do_GET(self):
        path = urlsplit(self.path).path

        if not path.startswith(PREFIX):
            self.send_error(404)
            return

        relative = path.removeprefix(PREFIX)
        asset = self.assets.get(relative)

        if asset is None:
            self.path = '/' + relative
            super().do_GET()
            return

        content_type, content = asset
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(content)


def main():
    if not (DIST / 'mushaf-reader/index.html').is_file():
        raise SystemExit('Build Prototype with pnpm --filter prototype build:preview.')

    client = os.environ.get('QF_PRODUCTION_CLIENT_ID')
    secret = os.environ.get('QF_PRODUCTION_CLIENT_SECRET')

    if not client or not secret:
        raise SystemExit(
            'Supply the production Quran Foundation client ID and secret to the preview process.'
        )

    try:
        loader = load_explorer if '--explorer' in sys.argv else load_assets
        assets = loader(client, secret)
    except (URLError, ValueError, KeyError) as error:
        status = getattr(error, 'code', None)
        detail = f' (HTTP {status})' if status is not None else ''
        raise SystemExit(
            f'Quran Foundation assets could not be loaded{detail}.'
        ) from None

    with ThreadingHTTPServer(
        ('127.0.0.1', 5186), partial(PreviewHandler, assets=assets)
    ) as server:
        route = (
            'quran-com-content-explorer/'
            if '--explorer' in sys.argv
            else 'mushaf-reader/?source=quran-com'
        )
        print(
            f'Local preview: http://127.0.0.1:5186{PREFIX}{route}',
            flush=True,
        )
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
