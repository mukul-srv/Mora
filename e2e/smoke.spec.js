const { test, expect } = require('@playwright/test')

test('a kept thought survives a reload, opens offline, and can be let go', async ({ page, context }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))

  await page.goto('/')
  await page.getByRole('link', { name: 'Open your library' }).click()
  await page.getByRole('button', { name: 'Capture a thought' }).first().click()
  await page.getByRole('textbox', { name: 'A thought, or a link to keep' }).fill('Lanterns along the harbour wall')
  await page.getByRole('dialog').getByRole('button', { name: /keep$/i }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // The second load is the first one the service worker serves
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(page.getByText(/lanterns/i).first()).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('article').getByRole('button', { name: /lanterns/i }).first().click()
  await expect(page).toHaveURL(/\/item\//)
  await context.setOffline(false)

  await page.getByRole('button', { name: 'Let it go' }).click()
  await page.getByRole('group', { name: 'Let go of this memory?' }).getByRole('button', { name: /let it go/i }).click()
  await expect(page).not.toHaveURL(/\/item\//)
  await page.goto('/moodboard')
  await expect(page.getByText(/nothing here yet/i)).toBeVisible()
  expect(errors).toEqual([])
})
