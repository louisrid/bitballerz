from playwright.sync_api import sync_playwright, expect
from browser_support import launch, open_page, preview, screen


def geometry(page):
    return {
        key: page.locator(selector).bounding_box()
        for key, selector in [
            ('header', '.game-header'), ('title', '.page-title'), ('progress', '#progress'), ('action', '.footer-main'),
        ]
    }


def aligned(reference, actual):
    for key, expected in reference.items():
        measured = actual[key]
        assert expected and measured, (key, expected, measured)
        assert all(abs(expected[i] - measured[i]) < 1.1 for i in expected), (key, expected, measured)


with preview() as url, sync_playwright() as playwright:
    browser = launch(playwright)
    for index, (width, height, touch) in enumerate([
        (390, 844, True), (320, 568, True), (844, 390, True), (1440, 900, False), (1024, 440, False),
    ]):
        context, page = open_page(browser, width, height, touch)
        page.goto(url)
        screen(page, 'name', '#club-input')
        reference = geometry(page)
        assert reference['action']['y'] + reference['action']['height'] <= height + 1
        page.locator('#club-input').fill('Northbridge Athletic')
        page.locator('#continue').click()
        screen(page, 'badge', '#badge-preview')
        aligned(reference, geometry(page))
        for category in [1, 2, 3, 0]:
            page.locator(f'[data-cat="{category}"]').click()
            expect(page.locator(f'#badge-options-{category}')).to_be_visible()
            aligned(reference, geometry(page))
            if category in [1, 2]:
                expect(page.locator('.option-grid button').first).to_be_visible()
                page.locator('#next-options').click()
                page.locator('#prev-options').click()
                aligned(reference, geometry(page))
        page.locator('#continue').click()
        screen(page, 'username', '#username-input')
        aligned(reference, geometry(page))
        page.locator('#username-input').fill(f'northbridge_{index}')
        expect(page.locator('#username-message')).to_have_text('Available')
        page.locator('#password-input').fill('layout-test-password')
        aligned(reference, geometry(page))
        page.locator('#continue').click()
        screen(page, 'friends', '#friend-query')
        aligned(reference, geometry(page))
        page.locator('#continue').click()
        screen(page, 'home', '#home-profile')
        footer = page.locator('#home-profile').bounding_box()
        assert footer['y'] + footer['height'] <= height + 1
        context.close()
        print(f'{width}×{height}: onboarding rails and badge actions aligned.', flush=True)
    browser.close()
