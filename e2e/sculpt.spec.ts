import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-ready', 'true');
});

async function addCube(page: Page) {
  const direct = page.getByRole('button', { name: 'Cubo', exact: true });
  if (await direct.isVisible()) await direct.click();
  else {
    await page.getByRole('button', { name: 'Aggiungi forma' }).click();
    await page.getByRole('button', { name: 'Cubo', exact: true }).click();
  }
}

function signature(page: Page) {
  return page.evaluate(() => {
    const mesh = window.__forma?.getState().project.objects[0]?.mesh;
    if (!mesh) return '';
    let sum = 0;
    for (const value of mesh.positions) sum += value;
    return `${mesh.positions.length}:${sum.toFixed(4)}`;
  });
}

test('sculpts with every brush and keeps a 1 nm edit', async ({ page }) => {
  test.setTimeout(120_000);
  await mkdir('/opt/cursor/artifacts', { recursive: true });
  await addCube(page);
  await page.getByRole('button', { name: 'Scolpisci' }).first().click();
  await expect(page.getByTestId('sculpt-bar')).toBeVisible();
  const point = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const view = document.querySelector('.viewport');
    if (!canvas || !view) return null;
    const rect = canvas.getBoundingClientRect();
    for (let y = rect.top + 70; y < rect.bottom - 90; y += 18) {
      for (let x = rect.left + 90; x < rect.right - 380; x += 18) {
        const el = document.elementFromPoint(x, y);
        if (!el || !view.contains(el)) continue;
        const hit = window.__forma?.debugHit(x, y)?.find((item) => item.type === 'Mesh' && item.id);
        if (hit) return { x, y };
      }
    }
    return null;
  });
  expect(point).toBeTruthy();
  if (!point) return;

  for (const brush of ['Tira/Spingi', 'Gonfia', 'Liscia', 'Appiattisci', 'Pizzica', 'Afferra']) {
    await page.getByRole('button', { name: brush, exact: true }).click();
    const before = await signature(page);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 12, point.y - 40, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => signature(page)).not.toBe(before);
  }
  await expect(page.getByText(/triangoli/)).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-scolpisci.png' });
  await page.getByRole('button', { name: 'Fine' }).click();

  await page.getByRole('button', { name: 'Modifica' }).click();
  const vertex = await page.evaluate(() => window.__forma?.frontVertexScreen() ?? null);
  expect(vertex).toBeTruthy();
  if (!vertex) return;
  await page.mouse.click(vertex.x, vertex.y);
  const beforeMm = await page.evaluate((index) => {
    const mesh = window.__forma?.getState().project.objects[0]?.mesh;
    return mesh?.positions[index * 3] ?? 0;
  }, vertex.index);
  await page.getByRole('button', { name: 'nm', exact: true }).click();
  const field = page.getByRole('textbox', { name: 'Vertice X' });
  await expect(field).toBeVisible();
  const shown = Number((await field.inputValue()).replace(/\./g, '').replace(',', '.'));
  await field.fill(String(shown + 1));
  await field.press('Enter');
  const expected = beforeMm + 1e-6;
  await expect.poll(async () => page.evaluate((index) => {
    const mesh = window.__forma?.getState().project.objects[0]?.mesh;
    return mesh?.positions[index * 3] ?? 0;
  }, vertex.index)).toBeCloseTo(expected, 8);

  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-ready', 'true');
  await expect.poll(async () => page.evaluate((index) => {
    const mesh = window.__forma?.getState().project.objects[0]?.mesh;
    return mesh?.positions[index * 3] ?? 0;
  }, vertex.index)).toBeCloseTo(expected, 8);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('menuitem', { name: /OBJ/ }).click();
  const download = await downloadPromise;
  const text = await download.createReadStream().then(async (stream) => {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks).toString('utf8');
  });
  expect(text).toContain(expected.toFixed(9).replace(/\.?0+$/, ''));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const id = window.__forma?.getState().project.objects[0]?.id;
    if (id) window.__forma?.getState().select(id, false);
  });
  const sculptTab = page.getByRole('tab', { name: 'Scolpisci' });
  if (await sculptTab.isVisible()) await sculptTab.click();
  await page.getByRole('button', { name: 'Scolpisci' }).click();
  await expect(page.getByTestId('sculpt-bar')).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-mobile-scolpisci.png' });
});
