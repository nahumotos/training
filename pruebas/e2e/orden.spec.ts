import { accesible, expect, test } from './ayuda';
import type { Page } from '@playwright/test';

// Ordenar los ejercicios de un día con las tres rayitas: arrastrando (mouse y dedo), con las
// flechas de cada fila y con el teclado. El orden queda guardado por día.

const orden = async (page: Page) => {
  await expect(page.locator('[data-bloque] h3').first()).toBeVisible();
  return (await page.locator('[data-bloque] h3').allTextContents()).map((t) =>
    t
      .replace(/^Ejercicio /, '')
      .split(':')[1]!
      .trim(),
  );
};

test('ordenar con el teclado y con las flechas, sin perder lo escrito', async ({ page }) => {
  await page.goto('/rutina/torso-b');
  const primera = page.getByRole('article', { name: /Press de hombro en máquina/ });
  await primera.getByRole('textbox', { name: /^Repeticiones de la serie 1/ }).fill('9');

  // Teclado: flecha abajo sobre las rayitas. El foco sigue en el mismo bloque.
  const asa = page.getByRole('button', { name: 'Mover Press de hombro en máquina convergente' });
  await asa.focus();
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() => orden(page))
    .toEqual([
      'Jalón al pecho, agarre cerrado o neutro',
      'Press de hombro en máquina convergente',
      'Press plano con mancuernas',
      'Remo con mancuerna a una mano',
      'Aperturas en polea o pec deck',
      'Elevación lateral',
      'Face pull en polea',
      'Extensión de tríceps sobre la cabeza',
      'Curl martillo',
    ]);
  await expect(asa).toBeFocused();
  await expect(page.getByText('Press de hombro en máquina convergente: posición 2 de 7.')).toBeAttached();
  await expect(primera.getByRole('heading', { level: 3 })).toContainText('2');

  // Un toque en las rayitas: modo ordenar, con filas cortas y flechas.
  await asa.click();
  await expect(page.getByRole('heading', { name: 'Ordenar', exact: true })).toBeVisible();
  await expect(primera.getByRole('textbox', { name: /^Repeticiones de la serie 1/ })).toBeHidden();
  await page.getByRole('button', { name: 'Subir la superserie Elevación lateral y Face pull en polea' }).click();
  await expect(page.getByRole('region', { name: 'Superserie 5a y 5b' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Subir Jalón al pecho, agarre cerrado o neutro' })).toBeDisabled();
  await accesible(page);

  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('heading', { name: 'Principal' })).toBeVisible();
  // Lo escrito antes de ordenar sigue ahí.
  await expect(primera.getByRole('textbox', { name: /^Repeticiones de la serie 1/ })).toHaveValue('9');

  // Queda guardado.
  await page.reload();
  expect((await orden(page)).slice(0, 2)).toEqual(['Jalón al pecho, agarre cerrado o neutro', 'Press de hombro en máquina convergente']);
  await expect(page.getByRole('region', { name: 'Superserie 5a y 5b' })).toContainText('Elevación lateral');

  // Volver al orden de la rutina.
  await page.getByRole('button', { name: /^Mover la superserie Extensión/ }).click();
  await page.getByRole('button', { name: 'Orden original' }).click();
  await expect.poll(async () => (await orden(page))[0]).toBe('Press de hombro en máquina convergente');
  await expect(page.getByRole('button', { name: 'Orden original' })).toHaveCount(0);
  await page.reload();
  expect((await orden(page))[0]).toBe('Press de hombro en máquina convergente');
});

test('arrastrar las rayitas cambia el orden (mouse y dedo)', async ({ page, context }, info) => {
  await page.goto('/rutina/torso-a');
  const antes = await orden(page);
  expect(antes[0]).toBe('Press de banca con barra');

  // Mouse: se aprieta, la lista se compacta y se baja el primero dos lugares.
  const asa = page.getByRole('button', { name: 'Mover Press de banca con barra' });
  const c = (await asa.boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2 + 12, { steps: 3 });
  await expect(page.getByRole('heading', { name: 'Ordenar', exact: true })).toBeVisible();
  const destino = (await page.locator('[data-bloque]').nth(2).boundingBox())!;
  const desde = (await asa.boundingBox())!;
  const pasos = 12;
  for (let i = 1; i <= pasos; i++) {
    await page.mouse.move(
      desde.x + desde.width / 2,
      desde.y + desde.height / 2 + ((destino.y + destino.height * 0.75 - (desde.y + desde.height / 2)) * i) / pasos,
    );
  }
  await page.mouse.up();
  await expect.poll(() => orden(page)).toEqual([antes[1], antes[2], antes[0], ...antes.slice(3)]);

  if (info.project.name !== 'movil') return;
  // Con el dedo: el último sube al primer lugar.
  // (el último bloque puede ser una superserie)
  const ultimo = page.locator('[data-bloque]').last();
  const primeroDelUltimo = ((await ultimo.locator('h3').first().textContent()) ?? '').split(':')[1]!.trim();
  const asaUltimo = page.getByRole('button', { name: /^Mover / }).last();
  // Al medio de la pantalla (abajo queda tapado por la barra de pestañas).
  await asaUltimo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const u = (await asaUltimo.boundingBox())!;
  const arriba = (await page.locator('[data-bloque]').first().boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const x = u.x + u.width / 2;
  const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  let y = u.y + u.height / 2;
  await toque('touchStart', y);
  const fin = arriba.y + arriba.height * 0.25;
  for (let i = 1; i <= 15; i++) {
    y = u.y + u.height / 2 + ((fin - (u.y + u.height / 2)) * i) / 15;
    await toque('touchMove', y);
    await page.waitForTimeout(20);
  }
  await toque('touchEnd', y);
  await expect.poll(async () => (await orden(page))[0]).toBe(primeroDelUltimo);
});
