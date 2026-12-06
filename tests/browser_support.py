"""Run browser checks against a built site with the real account handler and test storage."""
from contextlib import contextmanager
from pathlib import Path
import os
import subprocess

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'test-results'
USE_TLS = bool(os.environ.get('BITBALLERZ_TEST_TLS_CERT') and os.environ.get('BITBALLERZ_TEST_TLS_KEY'))


@contextmanager
def preview():
    if not (ROOT / 'dist/index.html').exists():
        raise RuntimeError('Run npm run build before testing the browser.')
    OUT.mkdir(exist_ok=True)
    env = dict(os.environ, BITBALLERZ_TEST_PORT='0')
    process = subprocess.Popen(
        ['node', 'tests/preview.mjs'], cwd=ROOT, stdout=subprocess.PIPE, text=True, env=env,
    )
    try:
        line = process.stdout.readline().strip()
        if not line.startswith('Preview ready on '):
            raise RuntimeError('Local preview did not start')
        scheme = 'https' if USE_TLS else 'http'
        yield f'{scheme}://127.0.0.1:{line.split()[-1]}/'
    finally:
        process.terminate()
        process.wait(timeout=5)


def launch(playwright):
    if os.environ.get('BITBALLERZ_TEST_ENGINE') == 'webkit':
        if not USE_TLS:
            raise RuntimeError('Set BITBALLERZ_TEST_TLS_CERT and BITBALLERZ_TEST_TLS_KEY to test secure cookies in WebKit.')
        return playwright.webkit.launch()
    executable = os.environ.get('BITBALLERZ_TEST_BROWSER')
    return playwright.chromium.launch(executable_path=executable, args=['--no-sandbox'])


def open_page(browser, width, height, touch, **kwargs):
    kwargs.setdefault('ignore_https_errors', USE_TLS)
    context = browser.new_context(
        viewport={'width': width, 'height': height}, is_mobile=touch, has_touch=touch,
        device_scale_factor=1, reduced_motion='reduce', **kwargs,
    )
    page = context.new_page()
    page.set_default_timeout(12000)
    return context, page


def screen(page, name, control=None):
    page.locator(f'html[data-screen="{name}"]').wait_for(state='attached')
    if control:
        page.locator(control).wait_for()
    page.evaluate('document.fonts.ready')


def assert_phone_frame(page):
    width = page.evaluate('document.documentElement.clientWidth')
    frame = page.locator('main.phone-frame').bounding_box()
    assert frame is not None
    assert abs(frame['width'] - min(width, 430)) <= 1, frame
    assert abs(frame['x'] + frame['width'] / 2 - width / 2) <= 1, frame
    assert page.evaluate("getComputedStyle(document.documentElement).backgroundColor") == 'rgb(0, 0, 0)'


def assert_match_focus_frame(page):
    width = page.evaluate('document.documentElement.clientWidth')
    toolbar = page.locator('#match-focus .focus-toolbar').first.bounding_box()
    assert toolbar is not None
    assert abs(toolbar['width'] - (min(width, 430) - 24)) <= 1, toolbar
    assert abs(toolbar['x'] + toolbar['width'] / 2 - width / 2) <= 1, toolbar


def assert_type(locator):
    family, stroke, ink, size, weight, casing = locator.evaluate("""element => {
      const style = getComputedStyle(element);
      const source = element.matches('input, textarea') ? getComputedStyle(element, '::placeholder') : style;
      return [style.fontFamily, style.webkitTextStrokeWidth, style.color, style.fontSize, style.fontWeight, source.textTransform];
    }""")
    assert family.split(',')[0].strip('"') in ('Inter Display', 'system-ui'), family
    assert 'system-ui' in family, family
    assert float(stroke.removesuffix('px')) == 0, stroke
    assert ink in ('rgb(0, 0, 0)', 'rgb(8, 8, 8)', 'rgb(255, 255, 255)'), ink
    assert size in ('29px', '24px', '20px', '16px', '14px', '13px', '12px'), size
    assert int(weight) >= 600, weight
    assert casing == 'lowercase', casing
