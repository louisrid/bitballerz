from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, assert_phone_frame, assert_type, launch, open_page, preview, screen


def capture(page, size, name, control=None):
    screen(page, name, control)
    assert_phone_frame(page)
    assert page.evaluate("getComputedStyle(document.body).fontFamily.includes('system-ui')")
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    if name == 'home':
        assert_type(page.locator('#home-profile span'))
    else:
        assert_type(page.locator('.loading-status' if name == 'loading' else '.welcome-word' if name == 'access' else '.page-title span'))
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
    expect(page.locator('#password-message')).to_have_text('Choose a password of at least 6 characters.')
    page.locator('#password-input').fill('north-pass-1')
    page.locator('#continue').click()
    capture(page, size, 'friends', '#friend-query')
    expect(page.locator('#progress')).to_contain_text('4 of 4')
    page.locator('#continue').click()
    capture(page, size, 'home', '#home-profile')
    expect(page.locator('.club-title')).to_have_text(name)
    expect(page.locator('[data-kit]')).to_have_count(3)
    assert not page.get_by_role('button', name='Play match').count()
    kit_preview = page.locator('#kit-preview')
    shirt = kit_preview.locator('svg path').first
    colours = [shirt.get_attribute('fill')]
    for kit in ('away', 'keeper', 'home'):
        option = page.locator(f'[data-kit="{kit}"]')
        option.click()
        expect(option).to_have_attribute('aria-pressed', 'true')
        expect(kit_preview).to_have_attribute('aria-label', f'{kit} kit')
        colours.append(shirt.get_attribute('fill'))
    assert len(set(colours[:3])) == 3 and colours[0] == colours[3]
    assert not page.locator('img[src*="guide.webp"], canvas').count()


def club_pages(page, url, size):
    page.locator('#home-settings').click()
    capture(page, size, 'settings', '#edit-name')
    page.locator('#edit-name').fill('Northbridge City')
    page.locator('#continue').click()
    expect(page.locator('.club-title')).to_have_text('Northbridge City')
    page.locator('#home-profile').click()
    capture(page, size, 'profile', '#club-account')
    page.locator('#edit-badge').click()
    capture(page, size, 'badge-edit', '#badge-preview')
    page.locator('#header-back').click()
    page.locator('#club-account').click()
    capture(page, size, 'account', '#save-password')
    assert page.locator('#generate-code, #recovery-value').count() == 0
    page.locator('#new-password').fill('north-pass-2')
    page.locator('#save-password').click()
    expect(page.locator('#notice')).to_contain_text('Password saved')
    assert_type(page.locator('#notice'))
    page.locator('#log-out').click()
    dialog = page.locator('#game-dialog')
    expect(dialog).to_be_visible()
    expect(dialog).to_have_css('background-color', 'rgb(0, 0, 0)')
    dialog.get_by_role('button', name='Cancel').click()
    code = 'north-pass-2'
    page.locator('summary').click()
    page.get_by_role('link', name='Open badge gallery').click()
    expect(page).to_have_title('bitballerz badge gallery')
    assert_phone_frame(page)
    assert page.locator('article').count() == 87
    assert page.locator('.size-row svg').count() == 120
    expect(page.locator('body')).to_have_css('background-color', 'rgb(0, 0, 0)')
    expect(page.locator('article span').first).to_have_css('color', 'rgb(255, 255, 255)')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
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
        capture(recovery, size, 'recover', '#login-username')
        recovery.locator('#login-username').fill('northbridge_' + size[0])
        recovery.locator('#login-password').fill('north-pass-1')
        recovery.locator('#continue').click()
        expect(recovery.locator('#login-message')).to_have_text('Wrong username or password.')
        recovery.locator('#login-password').fill(code)
        recovery.locator('#continue').click()
        screen(recovery, 'home', '#home-profile')
        expect(recovery.locator('.club-title')).to_have_text('Northbridge City')
        restored.close()

        page.wait_for_function('navigator.serviceWorker.controller !== null')
        assert page.evaluate('''async () => {
          const version = document.querySelector('meta[name=bitballerz-version]').content;
          const cache = await caches.open('bitballerz-v' + version);
          return Boolean(await cache.match('./src/typography.css?v=' + version));
        }''')
        context.set_offline(True)
        page.reload()
        capture(page, size, 'error', '#retry')
        expect(page.locator('#retry svg')).to_be_visible()
        expect(page.locator('#retry')).to_have_text('retry')
        page.goto(url + 'gallery.html?offline=1')
        assert page.locator('article').count() == 87
        assert_type(page.locator('h1'))
        context.close()
        print(f'{size}: onboarding, club pages, recovery, three kit previews and offline font passed.', flush=True)
    assert not errors, errors
    browser.close()
