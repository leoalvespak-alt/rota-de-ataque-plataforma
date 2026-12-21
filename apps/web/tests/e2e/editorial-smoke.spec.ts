import { expect as baseExpect, test } from '@playwright/test'
import JSZip from 'jszip'

const expect = baseExpect.configure({ timeout: 60_000 })
const email = process.env.EDITORIAL_E2E_EMAIL
const password = process.env.EDITORIAL_E2E_PASSWORD
const base = process.env.EDITORIAL_E2E_BASE_PATH ?? ''
test.skip(!email || !password, 'Requer sessão de QA configurada')
test.use({ timezoneId: 'America/Los_Angeles' })
test.setTimeout(180_000)

test('sessão autenticada mostra calendário, inbox e pacote da revisão', async ({ page }) => {
  const failures: string[] = []
  page.on('response', response => { if (response.status() >= 400 && new URL(response.url()).pathname.includes('/api/')) failures.push(`${response.status()} ${new URL(response.url()).pathname}`) })
  await page.goto(`${base}/login`, { waitUntil: 'networkidle' })
  await page.getByLabel('E-mail').fill(email!)
  await page.getByLabel('Senha').fill(password!)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/u, { timeout: 60_000 })
  const pulse = await page.request.get(`${base}/api/dashboard/today`)
  expect(pulse.ok()).toBe(true)
  expect((await pulse.json()).decisions.engagement).toBeGreaterThanOrEqual(1)
  await page.goto(`${base}/planejamento/calendario?item=00000000-0000-4000-8000-000000000102`)
  await expect(page.getByText('Calendário QA editorial').first()).toBeVisible()
  await expect(page.getByText('America/Sao_Paulo', { exact: false }).first()).toBeVisible()
  if (process.env.EDITORIAL_E2E_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.EDITORIAL_E2E_SCREENSHOT_DIR}/calendar.png`, fullPage: true })
  await page.reload()
  await expect(page.getByText('Calendário QA editorial').first()).toBeVisible()
  const pack = await page.request.get(`${base}/api/publications/00000000-0000-4000-8000-000000000102/assisted-pack?revision=1`)
  expect(pack.ok()).toBe(true)
  const zip = await JSZip.loadAsync(await pack.body())
  expect(await zip.file('legenda.txt')?.async('string')).toBe('Legenda QA editorial')
  await page.goto(`${base}/inbox`)
  await expect(page.getByText('Mensagem QA editorial').first()).toBeVisible()
  if (process.env.EDITORIAL_E2E_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.EDITORIAL_E2E_SCREENSHOT_DIR}/inbox.png`, fullPage: true })
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/u)
  expect(failures).toEqual([])
})
