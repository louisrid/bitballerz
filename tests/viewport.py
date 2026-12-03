"""Verify the painted viewport, and emulate browser chrome and keyboard resizing."""
import io

from PIL import Image
from playwright.sync_api import sync_playwright

from browser_support import launch, open_page, preview, screen


def pixel_image(page):
    return Image.open(io.BytesIO(page.screenshot())).convert('RGB')


def check(page, width, height, desktop=False):
    page.wait_for_function("(height) => parseFloat(document.documentElement.style.getPropertyValue('--app-height')) === height", arg=height)
    game = page.locator('#game').bounding_box()
    ui = page.locator('#screen').bounding_box()
    action = page.locator('#continue').bounding_box()
    expected_width = height * 9 / 19.5 if desktop else width
    assert abs(game['width'] - expected_width) < 1.1, game
    assert abs(game['x'] - (width - expected_width) / 2) < 1.1, game
    assert abs(game['y']) < 1.1 and game['height'] >= height - 1.1, game
    assert abs(ui['y'] + ui['height'] - height) < 1.1, ui
    assert action['y'] + action['height'] <= height + .5, action
    frame = pixel_image(page)
    assert frame.size == (width, height), frame.size
    bottom = {frame.getpixel((x, height - 1)) for x in range(int(game['x']) + 1, int(game['x'] + game['width']) - 1)}
    assert bottom == {(0, 134, 0)}, bottom
    if desktop:
        assert frame.getpixel((0, height - 1)) == frame.getpixel((width - 1, height - 1)) == (0, 0, 0)
    print(f'{width}×{height}: flat green to the bottom, desktop gutters black where applicable.', flush=True)


with preview() as url, sync_playwright() as playwright:
    browser = launch(playwright)
    context, page = open_page(browser, 390, 844, True)
    page.goto(url)
    screen(page, 'name', '#continue')
    for width, height in [(320, 568), (375, 667), (390, 844), (430, 932), (844, 390), (768, 1024), (1024, 768), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        check(page, width, height)

    field = page.locator('#club-input')
    field.focus()
    page.evaluate("""() => {
      const viewport = window.visualViewport;
      Object.defineProperty(viewport, 'height', {configurable: true, value: 490});
      Object.defineProperty(viewport, 'offsetTop', {configurable: true, value: 25});
      viewport.dispatchEvent(new Event('resize'));
    }""")
    page.wait_for_function("document.documentElement.style.getPropertyValue('--app-height') === '490px'")
    game = page.locator('#game').bounding_box()
    ui = page.locator('#screen').bounding_box()
    action = page.locator('#continue').bounding_box()
    assert game['height'] >= 844 and game['y'] == 0
    assert abs(ui['y'] + ui['height'] - 515) < 1.1 and action['y'] + action['height'] <= 515.5
    field_rect = field.bounding_box()
    assert field_rect['y'] + field_rect['height'] <= action['y']
    assert pixel_image(page).getpixel((0, 843)) == (0, 134, 0)

    page.evaluate("""() => {
      const viewport = window.visualViewport;
      delete viewport.height;
      delete viewport.offsetTop;
      viewport.dispatchEvent(new Event('resize'));
      document.querySelector('#game').style.setProperty('--safe-top', '47px');
      document.querySelector('#game').style.setProperty('--safe-bottom', '34px');
    }""")
    check(page, 390, 844)
    action = page.locator('#continue').bounding_box()
    assert action['y'] + action['height'] <= 810.5
    page.evaluate("""() => {
      document.querySelector('#game').style.height = '760px';
      document.querySelector('#screen').style.visibility = 'hidden';
      document.querySelector('.game-header').style.visibility = 'hidden';
    }""")
    assert pixel_image(page).getcolors(maxcolors=1) == [(390 * 844, (0, 134, 0))]
    context.close()

    context, page = open_page(browser, 1440, 900, False)
    page.goto(url)
    screen(page, 'name', '#continue')
    check(page, 1440, 900, desktop=True)
    page.set_viewport_size({'width': 1024, 'height': 440})
    check(page, 1024, 440, desktop=True)
    context.close()
    browser.close()
print('Viewport resize, simulated keyboard and safe-area recovery passed.', flush=True)
