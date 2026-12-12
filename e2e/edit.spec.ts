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

test('edits a vertex, push/pulls a face, sketches a solid and subtracts', async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir('/opt/cursor/artifacts', { recursive: true });
  await addShape(page, 'Cubo');
  await page.getByRole('button', { name: 'Modifica' }).click();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-editing', 'vertex');

  const vertex = await page.evaluate(() => window.__forma?.frontVertexScreen() ?? null);
  expect(vertex).toBeTruthy();
  if (!vertex) return;
  await page.mouse.click(vertex.x, vertex.y);
  const xField = page.getByRole('textbox', { name: 'Vertice X' });
  await expect(xField).toBeVisible();
  const beforeMm = await page.evaluate((index) => {
    const mesh = window.__forma?.getState().project.objects[0]?.mesh;
    return mesh?.positions[index * 3] ?? 0;
  }, vertex.index);
  const typed = Number((await xField.inputValue()).replace(/\./g, '').replace(',', '.'));
  await xField.fill(String(typed + 12));
  await xField.press('Enter');
  await expect.poll(async () => page.evaluate((index) => {
    const mesh = window.__forma?.getState().project.objects[0]?.mesh;
    return mesh?.positions[index * 3] ?? 0;
  }, vertex.index)).not.toBe(beforeMm);
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-modifica-vertice.png' });

  await page.getByRole('button', { name: 'Facce' }).click();
  const face = await page.evaluate(() => window.__forma?.topFaceClick() ?? null);
  expect(face).toBeTruthy();
  if (!face) return;
  await page.mouse.click(face.x, face.y);
  const distance = page.getByRole('textbox', { name: 'Distanza' });
  await distance.fill('20');
  await distance.press('Enter');
  await expect(page.getByTestId('bounds')).toHaveText(/Y\s+80/);
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-spingi-tira.png' });

  await page.getByRole('button', { name: 'Fine' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Disegna' }).click();
  await page.getByRole('button', { name: 'Rettangolo', exact: true }).click();
  await expect(page.getByTestId('sketch-bar')).toBeVisible();
  await page.waitForTimeout(300);
  const drag = await page.evaluate(() => window.__forma?.groundDrag() ?? null);
  expect(drag).toBeTruthy();
  if (!drag) return;
  await page.mouse.move(drag.start.x, drag.start.y);
  await page.mouse.down();
  await page.mouse.move(drag.end.x, drag.end.y, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('textbox', { name: 'Altezza estrusione' }).fill('25');
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-disegno.png' });
  await page.getByRole('button', { name: 'Crea solido' }).click();
  await expect(page.getByText('Estruso 1')).toBeVisible();
  await page.getByRole('textbox', { name: 'Posizione X' }).fill('10');
  await page.getByRole('textbox', { name: 'Posizione X' }).press('Enter');
  await page.getByRole('textbox', { name: 'Posizione Y' }).fill('30');
  await page.getByRole('textbox', { name: 'Posizione Y' }).press('Enter');
  await page.getByRole('textbox', { name: 'Posizione Z' }).fill('0');
  await page.getByRole('textbox', { name: 'Posizione Z' }).press('Enter');

  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.getByRole('button', { name: 'Cubo 1' }).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Estruso 1' }).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Sottrai' }).click();
  await expect.poll(async () => page.evaluate(() => {
    const objects = window.__forma?.getState().project.objects ?? [];
    return objects.filter((item) => item.type !== 'group').length;
  })).toBe(1);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('menuitem', { name: /STL/ }).click();
  const download = await downloadPromise;
  const bytes = await download.createReadStream().then(async (stream) => {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks);
  });
  expect(bytes.readUInt32LE(80)).toBeGreaterThan(12);
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-sottrai.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  const open = page.getByRole('button', { name: 'Apri proprietà' });
  if (await open.isVisible()) await open.click();
  const modificaTab = page.getByRole('tab', { name: 'Modifica' });
  if (await modificaTab.isVisible()) await modificaTab.click();
  const modifica = page.getByRole('button', { name: 'Modifica' });
  if (!(await modifica.isVisible())) {
    await page.getByRole('button', { name: 'Cubo 1' }).click();
    if (await open.isVisible()) await open.click();
  }
  await modifica.click();
  if (await open.isVisible()) await open.click();
  await expect(page.getByRole('button', { name: 'Vertici' })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/forma-mobile-modifica.png' });
});
