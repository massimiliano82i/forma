import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-ready', 'true');
});

async function addShape(page: Page, name: string) {
  const direct = page.getByRole('button', { name, exact: true });
  if (await direct.isVisible()) {
    await direct.click();
    return;
  }
  await page.getByRole('button', { name: 'Aggiungi forma' }).click();
  await page.getByRole('button', { name, exact: true }).click();
}

async function editWidth(page: Page, value: string) {
  const input = page.getByRole('textbox', { name: 'Larghezza' });
  if (!(await input.isVisible())) {
    const open = page.getByRole('button', { name: 'Apri proprietà' });
    if (await open.isVisible()) await open.click();
  }
  await input.fill(value);
  await input.press('Enter');
}

test('one finger orbits and two fingers pan', async ({ page }) => {
  const viewport = page.getByTestId('viewport');
  await expect(viewport).toHaveAttribute('data-applied-one', '0');
  await expect(viewport).toHaveAttribute('data-applied-two', '2');
  await expect(viewport).toHaveAttribute('data-orbit-one', '0');
  await page.getByRole('button', { name: 'Pianta' }).click();
  await expect(viewport).toHaveAttribute('data-applied-one', '1');
  await expect(viewport).toHaveAttribute('data-applied-two', '2');
});

test('adds a shape, edits a dimension, and reloads it', async ({ page }) => {
  await addShape(page, 'Cubo');
  await expect(page.getByTestId('bounds')).toHaveText(/X\s+80/);
  await editWidth(page, '150');
  await expect(page.getByTestId('bounds')).toHaveText(/X\s+150/);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('bounds')).toHaveText(/X\s+150/);
});

test('undo restores a deleted shape', async ({ page }) => {
  await addShape(page, 'Cubo');
  await editWidth(page, '80');
  await page.getByRole('button', { name: 'Elimina' }).click();
  await expect(page.getByText('Il foglio è vuoto')).toBeVisible();
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(page.getByTestId('bounds')).toHaveText(/X\s+80/);
});

test('exports a printable STL', async ({ page }) => {
  await addShape(page, 'Cubo');
  await editWidth(page, '150');
  await page.waitForTimeout(300);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('menuitem', { name: /STL/ }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  const bytes = await download.createReadStream().then(async (stream) => {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks);
  });
  expect(bytes.subarray(0, 5).toString('utf8')).not.toBe('solid');
  const count = bytes.readUInt32LE(80);
  expect(count).toBe(12);
  let minX = Infinity;
  let maxX = -Infinity;
  for (let triangle = 0; triangle < count; triangle += 1) {
    const base = 84 + triangle * 50;
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const x = bytes.readFloatLE(base + 12 + vertex * 12);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }
  }
  expect(maxX - minX).toBeGreaterThan(1490);
  expect(maxX - minX).toBeLessThan(1510);
});

test('imports a project file', async ({ page }) => {
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByTestId('import-json').setInputFiles({
    name: 'muro.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1,
      name: 'Muro',
      unit: 'cm',
      objects: [{
        id: 'muro-1',
        name: 'Muro',
        type: 'box',
        position: [0, 500, 0],
        rotation: [0, 0, 0],
        width: 1000,
        height: 1000,
        depth: 200,
        color: '#2A4E86',
        material: 'opaco',
      }],
    })),
  });
  await expect(page.locator('.project-name')).toHaveText('Muro');
  await expect(page.getByTestId('bounds')).toHaveText(/X\s+100/);
});

test('screenshots desktop and mobile', async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir('/opt/cursor/artifacts', { recursive: true });
  await addShape(page, 'Cubo');
  await addShape(page, 'Cilindro');
  const blue = page.getByRole('button', { name: 'Colore Blu' });
  if (!(await blue.isVisible())) await page.getByRole('button', { name: 'Apri proprietà' }).click();
  await blue.click();
  await addShape(page, 'Sfera');
  const sand = page.getByRole('button', { name: 'Colore Sabbia' });
  if (!(await sand.isVisible())) await page.getByRole('button', { name: 'Apri proprietà' }).click();
  await sand.click();
  await addShape(page, 'Toro');
  const green = page.getByRole('button', { name: 'Colore Verde' });
  if (!(await green.isVisible())) await page.getByRole('button', { name: 'Apri proprietà' }).click();
  await green.click();
  await page.getByRole('button', { name: 'Oggetti' }).click();
  await page.getByRole('button', { name: 'Cubo 1' }).click();
  await page.getByRole('button', { name: 'Inquadra' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-desktop.png' });

  await page.getByRole('button', { name: 'Tema scuro' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-desktop-scuro.png' });
  await page.getByRole('button', { name: 'Tema chiaro' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-mobile.png' });

  await page.getByRole('button', { name: 'Oggetti', exact: true }).click();
  await page.getByRole('button', { name: 'Apri proprietà' }).click();
  await page.getByRole('button', { name: 'Cubo 1' }).click();
  const reopen = page.getByRole('button', { name: 'Apri proprietà' });
  if (await reopen.isVisible()) await reopen.click();
  await expect(page.getByRole('textbox', { name: 'Larghezza' })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-mobile-proprieta.png' });
});
