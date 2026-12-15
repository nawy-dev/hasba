import { expect, test, type Page } from '@playwright/test'

const sizes = [
  { name: 'small phone', width: 320, height: 568 },
  { name: 'phone', width: 375, height: 667 },
  { name: 'narrow tall phone', width: 360, height: 705 },
  { name: 'tall phone', width: 390, height: 750 },
  { name: 'large phone', width: 412, height: 915 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'landscape phone', width: 740, height: 360 },
  { name: 'small laptop', width: 900, height: 600 },
  { name: 'desktop', width: 1280, height: 800 },
]

/** Every control must be fully on screen and big enough to tap, with no sideways scrolling. */
async function expectEverythingReachable(page: Page) {
  const problems = await page.evaluate(() => {
    const controls = document.querySelectorAll('.key, .function-key, .angle-toggle, .segmented button, .topbar button, .under-result button, .result')
    const clipped = [...controls].filter((element) => {
      const box = element.getBoundingClientRect()
      return box.top < -0.5 || box.left < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5 || box.height < 28
    }).map((element) => element.getAttribute('aria-label') ?? element.className)
    if (document.documentElement.scrollWidth > innerWidth) clipped.push('page scrolls sideways')
    // The expression, its result and the buttons under it must fit inside the screen area.
    const screen = document.querySelector('.screen')!.getBoundingClientRect()
    if (document.querySelector('.current')!.getBoundingClientRect().top < screen.top - 0.5) clipped.push('screen content is cut off')
    return clipped
  })
  expect(problems).toEqual([])
}

for (const size of sizes) {
  test(`${size.name} (${size.width}×${size.height})`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize(size)
    await page.goto('/')

    // The first key is a tap: it only lands once the app is ready, which keyboard shortcuts cannot guarantee.
    await page.getByRole('button', { name: 'اثنان' }).click()
    for (const key of ['+', '3', '*', '4']) await page.keyboard.press(key)
    await expect(page.getByTestId('preview')).toHaveText('= 14')
    await expectEverythingReachable(page)

    // Phones hide the scientific keys behind a switch; wider screens always show them.
    const scientific = page.getByRole('button', { name: 'علمية' })
    if (await scientific.count()) await scientific.click()
    await expect(page.getByRole('button', { name: 'إضافة إلى الذاكرة' })).toBeVisible()
    await page.getByRole('button', { name: 'إضافة إلى الذاكرة' }).click()
    await expect(page.getByLabel('الذاكرة', { exact: true })).toHaveText('M 14')
    await expectEverythingReachable(page)

    // The tallest state: a long expression with an error message under it.
    for (const key of '*123456789+987654321*55555+1/0') await page.keyboard.press(key)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expectEverythingReachable(page)
    expect(errors).toEqual([])
  })
}
