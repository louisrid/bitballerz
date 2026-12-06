from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, assert_type, launch, open_page, preview, screen


def assert_native(field):
    assert_type(field)
    assert field.evaluate("(element) => element instanceof HTMLInputElement && element.style.display !== 'none'")
    assert field.evaluate("(element) => getComputedStyle(element).webkitTextFillColor") == 'rgb(255, 255, 255)'
    assert field.evaluate("(element) => getComputedStyle(element).backgroundColor") == 'rgb(8, 8, 8)'
    assert field.get_attribute('spellcheck') == 'false'


with preview() as url, sync_playwright() as playwright:
    browser = launch(playwright)
    for width, height, touch in [(390, 844, True), (1440, 900, False)]:
        context, page = open_page(browser, width, height, touch)
        page.goto(url)
        screen(page, 'name', '#club-input')
        field = page.locator('#club-input')
        assert field.input_value()
        assert_native(field)
        enter = field.tap if touch else field.click
        enter()
        expect(field).to_be_focused()
        expect(field).to_have_value('')
        field.press_sequentially('Riverdale County')
        field.evaluate('(element) => element.setSelectionRange(10, 16)')
        field.press_sequentially('Town')
        expect(field).to_have_value('Riverdale Town')
        field.blur()
        enter()
        expect(field).to_have_value('Riverdale Town')
        page.locator('#random-name').click()
        assert field.input_value()
        enter()
        expect(field).to_have_value('')
        field.fill('Westmoor City')
        page.locator('#continue').click()
        screen(page, 'badge', '#badge-preview')
        page.locator('#header-back').click()
        expect(field).to_have_value('Westmoor City')
        page.reload()
        screen(page, 'name', '#club-input')
        expect(field).to_have_value('Westmoor City')
        enter()
        expect(field).to_have_value('')
        expect(field).to_be_focused()
        assert_native(field)
        assert not page.locator('.letter-overlay, .letter-caret, .letter-native').count()
        page.screenshot(path=str(OUT / f'native-input-{width}.png'))
        context.close()
    browser.close()
print('Native outlined input, selection, clear-on-entry, refocus and restored drafts passed.', flush=True)
