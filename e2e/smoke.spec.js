const { test, expect } = require('@playwright/test')

test('a kept thought survives a reload and can be let go', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))

  await page.goto('/')
  await page.getByRole('link', { name: 'Open your library' }).click()
  await page.getByRole('button', { name: 'Capture a thought' }).first().click()
  await page.getByRole('textbox', { name: 'A thought, or a link to keep' }).fill('Lanterns along the harbour wall')
  await page.getByRole('button', { name: 'Keep', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.reload()
  await page.getByText(/lanterns/i).first().click()
  await expect(page).toHaveURL(/\/item\//)

  await page.getByRole('button', { name: /let go/i }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: /let/i }).click()
  await page.goto('/moodboard')
  await page.reload()
  await expect(page.getByText(/lanterns/i)).toHaveCount(0)
  expect(errors).toEqual([])
})
