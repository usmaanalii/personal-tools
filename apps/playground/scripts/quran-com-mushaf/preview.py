"""Serve the local build and keep authorised Quran Foundation assets in memory."""

import base64
import json
import os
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


def load_assets(client, secret):
    basic = base64.b64encode(f'{client}:{secret}'.encode()).decode()
    authorization = json.loads(
        read(
            'https://oauth2.quran.foundation/oauth2/token',
            {
                'Authorization': f'Basic {basic}',
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            urlencode(
                {'grant_type': 'client_credentials', 'scope': 'content.quran.read'}
            ).encode(),
        )
    )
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
            {'x-client-id': client, 'x-auth-token': authorization['access_token']},
        )
        font = pool.submit(
            read, 'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p1.woff2'
        )
        return {
            'quran-com-mushaf/page-1.json': ('application/json', page.result()),
            'quran-com-mushaf/page-1.woff2': ('font/woff2', font.result()),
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
    if not (DIST / 'quran-com-mushaf/index.html').is_file():
        raise SystemExit(
            'Build Playground with VITE_QURAN_COM_MUSHAF_PREVIEW=true pnpm --filter playground build:preview.'
        )

    client = os.environ.get('QF_PRODUCTION_CLIENT_ID')
    secret = os.environ.get('QF_PRODUCTION_CLIENT_SECRET')

    if not client or not secret:
        raise SystemExit(
            'Supply the production Quran Foundation client ID and secret to the preview process.'
        )

    try:
        assets = load_assets(client, secret)
    except (URLError, ValueError, KeyError) as error:
        status = getattr(error, 'code', None)
        detail = f' (HTTP {status})' if status is not None else ''
        raise SystemExit(
            f'Quran Foundation assets could not be loaded{detail}.'
        ) from None

    with ThreadingHTTPServer(
        ('127.0.0.1', 5186), partial(PreviewHandler, assets=assets)
    ) as server:
        print(
            f'Local preview: http://127.0.0.1:5186{PREFIX}quran-com-mushaf/', flush=True
        )
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
