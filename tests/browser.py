from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, assert_type, launch, open_page, preview, screen


def capture(page, size, name, control=None):
    screen(page, name, control)
    assert page.evaluate("document.fonts.check('16px Anton')")
    assert page.evaluate("Array.from(document.fonts).some(face => face.family === 'Anton' && face.status === 'loaded')")
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    if name == 'home':
        assert_type(page.locator('#start-match span'))
    elif name not in ('match',):
        assert_type(page.locator('.loading-status' if name == 'loading' else '.page-title span'))
    footer = page.locator('.footer-main')
    if footer.count():
        box = footer.bounding_box()
        assert box['y'] + box['height'] <= page.viewport_size['height'] + 1, (name, box)
    page.screenshot(path=str(OUT / f'{size}-{name}.png'))


def onboarding(page, url, size):
    page.goto(url)
    capture(page, size, 'loading')
    capture(page, size, 'name', '#club-input')
    expect(page.locator('#progress')).to_contain_text('1 of 4')
    name = 'Northbridge Athletic ' + size.title()
    page.locator('#club-input').fill(name)
    page.locator('#continue').click()
    capture(page, size, 'badge', '#badge-preview')
    expect(page.locator('#progress')).to_contain_text('2 of 4')
    page.locator('[data-cat="1"]').click()
    while not page.locator('[data-choice="3"]').count():
        page.locator('#next-options').click()
    page.locator('[data-choice="3"]').click()
    page.locator('#header-back').click()
    expect(page.locator('#club-input')).to_have_value(name)
    page.locator('#continue').click()
    page.locator('[data-cat="1"]').click()
    expect(page.locator('[data-choice="3"]')).to_have_attribute('aria-pressed', 'true')
    page.locator('[data-cat="2"]').click()
    while not page.locator('[data-choice="2"]').count():
        page.locator('#next-options').click()
    page.locator('[data-choice="2"]').click()
    page.reload()
    screen(page, 'badge', '#badge-preview')
    page.locator('[data-cat="2"]').click()
    expect(page.locator('[data-choice="2"]')).to_have_attribute('aria-pressed', 'true')
    page.locator('#continue').click()
    screen(page, 'username', '#username-input')
    expect(page.locator('#progress')).to_contain_text('3 of 4')
    page.locator('#username-input').fill('northbridge_' + size[0])
    expect(page.locator('#username-message')).to_have_text('Available')
    capture(page, size, 'username', '#username-input')
    page.locator('#continue').click()
    capture(page, size, 'friends', '#friend-query')
    expect(page.locator('#progress')).to_contain_text('4 of 4')
    page.locator('#continue').click()
    capture(page, size, 'home', '#start-match')
    expect(page.locator('.club-title')).to_have_text(name)
    page.locator('[data-kit="away"]').click()
    expect(page.locator('[data-kit="away"]')).to_have_attribute('aria-pressed', 'true')


def club_pages(page, url, size):
    page.locator('#home-settings').click()
    capture(page, size, 'settings', '#edit-name')
    page.locator('#edit-name').fill('Northbridge City')
    page.locator('#continue').click()
    expect(page.locator('.club-title')).to_have_text('Northbridge City')
    page.locator('#profile-link').click()
    capture(page, size, 'profile', '#club-account')
    page.locator('#edit-badge').click()
    capture(page, size, 'badge-edit', '#badge-preview')
    page.locator('#header-back').click()
    page.locator('#club-account').click()
    capture(page, size, 'account', '#generate-code')
    page.locator('#generate-code').click()
    code = page.locator('#recovery-value').text_content()
    assert code.startswith('BB-')
    page.locator('#copy-code').click()
    expect(page.locator('#notice')).to_contain_text('Recovery code copied')
    assert_type(page.locator('#notice'))
    page.locator('summary').click()
    page.get_by_role('link', name='Open badge gallery').click()
    expect(page).to_have_title('bitballerz badge gallery')
    assert page.locator('article').count() == 87
    assert page.locator('.size-row svg').count() == 120
    assert_type(page.locator('h1'))
    page.screenshot(path=str(OUT / f'{size}-gallery.png'))
    page.goto(url)
    screen(page, 'home', '#home-friends')
    page.locator('#home-friends').click()
    capture(page, size, 'friends-page', '#friend-query')
    page.locator('#friend-query').fill('zzyyxnotfound')
    expect(page.get_by_text('No new players found.')).to_be_visible()
    page.locator('#continue').click()
    return code


with preview() as url, sync_playwright() as playwright:
    browser = launch(playwright)
    errors = []
    sessions = []
    for size, width, height, touch in [('mobile', 390, 844, True), ('desktop', 1440, 900, False)]:
        context, page = open_page(browser, width, height, touch, permissions=['clipboard-read', 'clipboard-write'])
        page.on('pageerror', lambda error: errors.append(str(error)))
        onboarding(page, url, size)
        code = club_pages(page, url, size)

        restored, recovery = open_page(browser, width, height, touch)
        recovery.on('pageerror', lambda error: errors.append(str(error)))
        recovery.goto(url)
        screen(recovery, 'name', '#restore-link')
        recovery.locator('#header-back').click()
        capture(recovery, size, 'access', '#existing')
        recovery.locator('#existing').click()
        capture(recovery, size, 'recover', '#recovery-input')
        recovery.locator('#recovery-input').fill('bad-code')
        recovery.locator('#continue').click()
        expect(recovery.locator('#recovery-message')).to_have_text('Invalid recovery code.')
        recovery.locator('#recovery-input').fill(code)
        recovery.locator('#continue').click()
        screen(recovery, 'home', '#start-match')
        expect(recovery.locator('.club-title')).to_have_text('Northbridge City')
        restored.close()

        page.locator('#practice-match').click()
        capture(page, size, 'match', '#match-pitch')
        page.locator('#shoot').click()
        expect(page.locator('#match-flash')).to_be_visible(timeout=3500)
        assert_type(page.locator('#match-flash'))
        page.locator('#header-back').click()
        expect(page.locator('#game-dialog')).to_be_visible()
        page.locator('#dialog-cancel').click()
        expect(page.locator('#match-pitch')).to_be_visible()
        page.locator('#header-back').click()
        page.locator('#dialog-confirm').click()
        screen(page, 'home', '#start-match')
        page.locator('#start-match').click()
        screen(page, 'match', '#match-pitch')
        sessions.append((size, context, page))

    for size, context, page in sessions:
        expect(page.locator('.page-title span')).to_have_text('Full time', timeout=55000)
        capture(page, size, 'match-result', '#continue')
        expect(page.get_by_text('Practice result saved.')).to_be_visible()
        page.locator('#continue').click()
        screen(page, 'home', '#start-match')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        assert page.evaluate('''async () => {
          const cache = await caches.open('bitballerz-v42');
          return Boolean(await cache.match('./assets/fonts/Anton-Regular.woff2?v=42'));
        }''')
        context.set_offline(True)
        page.reload()
        capture(page, size, 'error', '#retry')
        page.goto(url + 'gallery.html?offline=1')
        assert page.locator('article').count() == 87
        assert_type(page.locator('h1'))
        context.close()
        print(f'{size}: onboarding, club pages, recovery, gameplay, results and offline font passed.', flush=True)
    assert not errors, errors
    browser.close()
