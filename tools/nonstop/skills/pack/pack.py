#!/usr/bin/env python3
"""Packs one article and its pictures into a ZIP that Non-stop can open.

    pack.py <url | page.html | notes.md> [-o folder]

The text is never rewritten: only the addresses of pictures change. A web page stays HTML inside the ZIP;
Non-stop turns it into Markdown with the same converter it uses for pasted pages. Needs Python 3.8+ and curl.
"""
import argparse, html, os, re, shutil, subprocess, sys, tempfile, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

PAGE_MAX, PIC_MAX, PIC_COUNT = 20_000_000, 20_000_000, 120
AGENT = 'Mozilla/5.0 (compatible; nonstop-pack/1.0)'


class Stop(Exception):
    pass


def fetch(url, out, limit, referer=None):
    """Downloads url to out. Returns (status, content type, final address)."""
    if not re.match(r'https?://', url, re.I):
        raise Stop('只支援 http 和 https 網址')
    cmd = ['curl', '-sSL', '--compressed', '--proto', '=http,https', '--proto-redir', '=http,https', '--max-redirs', '8',
           '--connect-timeout', '15', '--max-time', '60', '--max-filesize', str(limit), '-A', AGENT, '-o', str(out),
           '-w', '%{http_code}\n%{content_type}\n%{url_effective}']
    if referer:
        cmd += ['-e', referer]
    try:
        r = subprocess.run(cmd + ['--url', url], capture_output=True, text=True, encoding='utf-8', errors='replace')
    except FileNotFoundError:
        raise Stop('找不到 curl,請先安裝 curl')
    if r.returncode:
        raise Stop((r.stderr.strip().splitlines() or ['下載失敗'])[-1])
    code, ctype, final = (r.stdout.split('\n') + ['', '', ''])[:3]
    return int(code or 0), ctype.lower(), final or url


def kind_of(data):
    """File extension from the first bytes, or None when it is not a picture."""
    for sig, ext in ((b'\x89PNG', 'png'), (b'\xff\xd8\xff', 'jpg'), (b'GIF8', 'gif'), (b'BM', 'bmp')):
        if data.startswith(sig):
            return ext
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'webp'
    if data[4:12] in (b'ftypavif', b'ftypavis'):
        return 'avif'
    head = data[:2000].lstrip(b'\xef\xbb\xbf \r\n\t').lower()
    return 'svg' if head[:1] == b'<' and b'<svg' in head else None


class Pictures:
    """Collects addresses while the text is read, then loads them all at once."""

    def __init__(self, base, folder, tmp):
        self.base, self.folder, self.tmp = base, folder, tmp   # base: address of the page; folder: where a local file lies
        self.refs, self.names, self.failed = [], {}, []
        self.vault = False   # Obsidian: a picture may lie in any folder below

    def add(self, ref):
        ref = ref.strip()
        if self.base:
            ref = urljoin(self.base, ref)
        if ref not in self.refs:
            self.refs.append(ref)
        return f'\ue000{self.refs.index(ref)}\ue001'

    def local(self, ref):
        for r in (ref, unquote(ref), re.sub(r'[?#].*$', '', unquote(ref))):
            p = self.folder / re.sub(r'^file://', '', r)
            if p.is_file():
                return p
        name = Path(unquote(ref)).name
        return next((p for p in self.folder.rglob('*') if p.name == name and p.is_file()), None) if name and self.vault else None

    def load(self, k):
        ref = self.refs[k]
        try:
            if re.match(r'(https?:)?//', ref, re.I):
                p = self.tmp / f'p{k}'
                code, _, _ = fetch('https:' + ref if ref.startswith('//') else ref, p, PIC_MAX, self.base)
                if code != 200:
                    raise Stop(f'HTTP {code}')
            else:
                p = self.folder and self.local(ref)
                if not p:
                    raise Stop('找不到檔案')
                if p.stat().st_size > PIC_MAX:
                    raise Stop('檔案太大')
            data = p.read_bytes()
            ext = kind_of(data)
            if not ext:
                raise Stop('不是圖片')
            return ext, data
        except (Stop, OSError, ValueError) as e:
            return None, str(e)

    def finish(self, text, zf):
        todo = range(min(len(self.refs), PIC_COUNT))
        with ThreadPoolExecutor(8) as pool:
            for k, (ext, data) in zip(todo, pool.map(self.load, todo)):
                if ext:
                    self.names[k] = f'images/{len(self.names) + 1:03}.{ext}'
                    zf.writestr(self.names[k], data, zipfile.ZIP_DEFLATED if ext in ('svg', 'bmp') else zipfile.ZIP_STORED)
                else:
                    self.failed.append((self.refs[k], data))
        self.failed += [(r, f'超過 {PIC_COUNT} 張') for r in self.refs[PIC_COUNT:]]
        return re.sub('\ue000(\\d+)\ue001', lambda m: self.names.get(int(m[1])) or '', text)


# ---------- HTML ----------
ATTRS = re.compile(r'''([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))''')
TAG = r'''(?:[^>"']|"[^"]*"|'[^']*')*'''


def attrs(tag):
    return {m[1].lower(): html.unescape(next(x for x in m.groups()[1:] if x is not None)) for m in ATTRS.finditer(tag)}


def from_set(s):
    """The candidate of a srcset nearest to 1400 pixels wide."""
    out = []
    for m in re.finditer(r'(\S+?)(?:\s+([\d.]+)([wx]))?\s*(?:,\s+|,$|$)', (s or '').strip()):
        if m[1] and not m[1].startswith('data:'):
            n = float(m[2] or 1)
            out.append((abs((n if m[3] == 'w' else n * 700) - 1400), m[1]))
    return min(out)[1] if out else ''


def address(a):
    for k in ('data-original', 'data-src', 'data-lazy-src', 'data-actualsrc', 'data-original-src'):
        if a.get(k) and not a[k].startswith('data:'):
            return a[k]
    src = a.get('src', '')
    return from_set(a.get('data-srcset') or a.get('srcset')) or ('' if src.startswith('data:') else src)


def read_html(raw, ctype):
    m = re.search(r'charset=["\']?([\w-]+)', ctype) or re.search(rb'<meta[^>]+charset=["\']?([\w-]+)', raw[:4096], re.I)
    enc = (m[1].decode() if m and isinstance(m[1], bytes) else m[1]) if m else 'utf-8'
    try:
        return raw.decode(enc)
    except (LookupError, UnicodeDecodeError):
        return raw.decode('utf-8', 'replace')


def do_html(text, pics):
    text = re.sub(r'<!--.*?-->|<(script|style|template)\b.*?</\1\s*>', lambda m: m[0] if re.match(r'<script[^>]+math/tex', m[0], re.I) else '', text, flags=re.S | re.I)
    m = re.search(rf'<base\b{TAG}>', text, re.I)
    if m and pics.base and attrs(m[0]).get('href'):
        pics.base = urljoin(pics.base, attrs(m[0])['href'])

    def image(tag, more=''):
        a = attrs(tag)
        if a.get('src', '').startswith('data:') and len(a['src']) > 3000:
            return tag   # the picture is already in the page
        u = address(a) or more
        size = [int(m[0]) for m in (re.match(r'\d+(?![\d.]*%)', a.get(k, '')) for k in ('width', 'height')) if m]
        if not u or any(n < 40 for n in size):   # icons and tracking pixels
            return ''
        keep = ''.join(f' {k}="{html.escape(a[k])}"' for k in ('alt', 'width', 'height', 'aria-hidden') if k in a)
        return f'<img src="{pics.add(u)}"{keep}>'

    def picture(m):
        img = re.search(rf'<img\b{TAG}>', m[0], re.I)
        src = [attrs(s) for s in re.findall(rf'<source\b{TAG}>', m[0], re.I)]
        return image(img[0] if img else '<img>', next(filter(None, (from_set(s.get('srcset') or s.get('data-srcset')) for s in src)), ''))

    def lazy(m):
        real = re.search(rf'<img\b{TAG}>', html.unescape(m[2]), re.I)
        return m[1] if address(attrs(m[1])) or not real else real[0]

    text = re.sub(rf'(<img\b{TAG}>)\s*<noscript[^>]*>(.*?)</noscript\s*>', lazy, text, flags=re.S | re.I)
    text = re.sub(r'<noscript[^>]*>.*?</noscript\s*>', '', text, flags=re.S | re.I)
    # menus and footers have pictures too: with one <article> or <main>, only what lies inside is loaded
    a, z = 0, len(text)
    for tag in ('article', 'main'):
        box = [m.start() for m in re.finditer(rf'<{tag}[\s>]', text, re.I)], [m.start() for m in re.finditer(rf'</{tag}\s*>', text, re.I)]
        if len(box[0]) == len(box[1]) == 1:
            a, z = box[0][0], box[1][0]
            break
    text = re.sub(rf'<picture\b.*?</picture\s*>|<img\b{TAG}>', lambda m: '' if not a <= m.start() < z else picture(m) if m[0][:4].lower() == '<pic' else image(m[0]), text, flags=re.S | re.I)
    text = re.sub(rf'<base\b{TAG}>|<meta[^>]+charset[^>]*>|<link\b{TAG}>', '', text, flags=re.I)
    if pics.base:   # links in the text keep working
        text = re.sub(r'(<a\b[^>]*?\shref=)(["\'])(?!https?:|#|mailto:|javascript:)([^"\']*)\2', lambda m: f'{m[1]}"{html.escape(urljoin(pics.base, html.unescape(m[3])))}"', text, flags=re.I)
    body = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(nav|footer|header|aside)\b.*?</\1\s*>|<head\b.*?</head\s*>', '', text, flags=re.S | re.I)))).strip()
    if len(body) < 400:
        raise Stop('網頁裡的內文太少。它可能要登入,或要在瀏覽器裡才會顯示內容。請改用瀏覽器「列印 → 存成 PDF」')
    t = re.search(r'<title[^>]*>(.*?)</title', text, re.S | re.I) or re.search(r'<h1[^>]*>(.*?)</h1', text, re.S | re.I)
    return '<!doctype html><meta charset="utf-8">\n' + re.sub(r'^\s*<!doctype[^>]*>', '', text, flags=re.I), html.unescape(re.sub(r'<[^>]+>', '', t[1])).strip() if t else ''


# ---------- Markdown ----------
CODE = r'^ {0,3}(?P<f>`{3,}|~{3,})[^\n]*\n.*?(?:^ {0,3}(?P=f)[^\n]*$|\Z)|(?P<t>`+)(?!`).*?[^`](?P=t)(?!`)'
MDPIC = re.compile(rf'(?P<code>{CODE})|!\[\[(?P<ob>[^\]|\n]+)(?:\|(?P<oalt>[^\]\n]*))?\]\]|!\[(?P<alt>(?:\\.|[^\]\\\n])*)\]\((?P<d>(?:<[^>\n]*>|[^()<\n]|\([^()\n]*\))*)\)'
                   rf'|!\[(?P<ralt>[^\]\n]*)\]\[(?P<ref>[^\]\n]*)\]|(?P<img><img\b{TAG}>)', re.S | re.M | re.I)


def do_md(text, pics):
    text = text.replace('\r\n', '\n').replace('\r', '\n').lstrip('\ufeff')
    pics.vault = '![[' in text
    dest = lambda d: re.match(r'<([^>]*)>', d.strip())[1] if d.strip().startswith('<') and '>' in d else re.sub(r'''\s+("[^"]*"|'[^']*'|\([^)]*\))$''', '', d.strip())
    defs = {m[1].lower(): dest(m[2]) for m in re.finditer(r'^ {0,3}\[([^\]^][^\]]*)\]:\s*(<[^>\n]*>|\S+)', text, re.M)}

    def one(m):
        if m['code']:
            return m[0]
        if m['ob']:
            alt, u = m['oalt'] or '', m['ob'].strip()
            if not re.search(r'\.(png|jpe?g|gif|webp|svg|avif|bmp)$', u, re.I):
                return m[0]
            alt = '' if re.fullmatch(r'\d+(x\d+)?', alt) else alt
        elif m['img']:
            a = attrs(m['img'])
            alt, u = a.get('alt', ''), address(a)
        elif m['ref'] is not None:
            alt, u = m['ralt'], defs.get((m['ref'] or m['ralt']).lower(), '')
        else:
            alt, u = m['alt'], dest(m['d'])
        return m[0] if not u or u.startswith('data:') else f'![{alt}]({pics.add(u)})'

    text = MDPIC.sub(one, text)
    t = re.search(r'^#{1,6}\s+(.+?)\s*#*$', text, re.M)
    name = re.sub(r'\[?!\[[^\]]*\]\([^)]*\)(\]\([^)]*\))?', '', t[1]) if t else ''   # badges are not part of the title
    return text, html.unescape(re.sub(r'[*_`]|\[([^\]]*)\]\([^)]*\)', lambda m: m[1] or '', name)).strip(' ·|-')


# ---------- main ----------
def free(folder, title, ext):
    name = re.sub(r'\s+', ' ', re.sub(r'[\\/:*?"<>|\x00-\x1f\ue000\ue001]', ' ', title)).strip(' .')[:70].strip() or 'article'
    for k in range(1, 1000):
        p = folder / f'{name}{"" if k == 1 else f" ({k})"}{ext}'
        if not p.exists():
            return p
    raise Stop('同名的檔案太多了')


def run(src, folder):
    with tempfile.TemporaryDirectory() as t:
        tmp, base, local, ctype = Path(t), None, None, ''
        if re.match(r'https?://', src, re.I):
            src = re.sub(r'^https?://github\.com/([^/]+/[^/]+)/blob/', r'https://raw.githubusercontent.com/\1/', src)
            ax = re.match(r'https?://(?:www\.|export\.)?arxiv\.org/(?:abs|pdf|html)/((?:[a-z-]+(?:\.[A-Z]{2})?/)?\d[\d.]*\d(?:v\d+)?)', src, re.I)
            code, ctype, base = fetch(f'https://arxiv.org/html/{ax[1]}' if ax else src, tmp / 'page', PAGE_MAX)
            if ax and code == 404:
                raise Stop(f'這篇 arXiv 論文沒有 HTML 版。請下載 PDF,直接拖進 Non-stop:https://arxiv.org/pdf/{ax[1]}')
            if code != 200:
                raise Stop(f'網站回應 HTTP {code}' + ('。它可能不允許程式下載,或要先登入。請改用瀏覽器「列印 → 存成 PDF」' if code in (401, 402, 403, 429) else ''))
            raw = (tmp / 'page').read_bytes()
            is_md = bool(re.search(r'\.(md|markdown)$', urlsplit(base).path, re.I)) or 'markdown' in ctype
        else:
            p = Path(src).expanduser()
            if not p.is_file():
                raise Stop(f'找不到檔案:{src}')
            raw, local, is_md = p.read_bytes(), p.resolve().parent, p.suffix.lower() in ('.md', '.markdown')
            if not is_md and p.suffix.lower() not in ('.html', '.htm', '.xhtml'):
                raise Stop('只支援網址、.html 和 .md。PDF 可以直接拖進 Non-stop')
        if raw[:5] == b'%PDF-':
            out = free(folder, Path(unquote(urlsplit(src).path)).stem, '.pdf')
            shutil.copyfile(tmp / 'page', out)
            return print(f'這是 PDF,不用打包,直接拖進 Non-stop:\n{out}')
        pics = Pictures(base, local, tmp)
        text, title = do_md(raw.decode('utf-8', 'replace'), pics) if is_md else do_html(read_html(raw, ctype), pics)
        out = free(folder, title or Path(unquote(urlsplit(src).path)).stem, '.zip')
        part = tmp / 'out.zip'
        with zipfile.ZipFile(part, 'w', zipfile.ZIP_DEFLATED) as zf:
            text = pics.finish(text, zf)
            zf.writestr('article.md' if is_md else 'article.html', text)
        shutil.copyfile(part, out)
        print(f'已打包:{out}\n標題:{title or "(沒有標題)"}\n圖片:放進 {len(pics.names)} 張,大小 {out.stat().st_size / 1e6:.1f} MB')
        if pics.failed:
            print(f'沒有放進去的 {len(pics.failed)} 張:')
            for ref, why in pics.failed[:10]:
                print(f'- {ref[:160]}:{why}')


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding='utf-8', errors='replace')
    a = argparse.ArgumentParser(description='把文章和圖片打包成 Non-stop 能讀的 ZIP')
    a.add_argument('source', help='網址、.html 或 .md')
    a.add_argument('-o', '--out', help='存到哪個資料夾')
    a = a.parse_args()
    down = Path.home() / 'Downloads'
    folder = Path(a.out).expanduser() if a.out else down if down.is_dir() else Path.cwd()
    try:
        folder.mkdir(parents=True, exist_ok=True)
        run(a.source, folder.resolve())
    except (Stop, OSError) as e:
        print(f'沒有打包成功:{e}', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
