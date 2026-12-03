import { accesible, expect, sinDesborde, test } from './ayuda';

const RUTAS = [
  { ruta: '/', titulo: /Lunes 16 de noviembre/ },
  { ruta: '/rutina', titulo: /Torso \/ Pierna/ },
  { ruta: '/rutina/torso-a', titulo: /Torso A/ },
  { ruta: '/rutina/pierna-b', titulo: /Pierna B/ },
  { ruta: '/comidas', titulo: /Lunes 16 de noviembre/ },
  { ruta: '/progreso', titulo: /Cómo vas/ },
  { ruta: '/plan', titulo: /.+/ },
  { ruta: '/ajustes', titulo: /Tu cuenta y tus metas/ },
];

test.describe('cada pantalla', () => {
  for (const { ruta, titulo } of RUTAS) {
    test(`${ruta}: carga, sin scroll horizontal y accesible`, async ({ page }) => {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo);
      await expect(page).toHaveTitle(/Forja/);
      await sinDesborde(page);
      await accesible(page);
    });
  }

  test('en modo oscuro también es accesible (contraste)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const { ruta } of RUTAS) {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await accesible(page);
    }
  });

  test('en tablet (768 px) tampoco hay scroll horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    for (const { ruta } of RUTAS) {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await sinDesborde(page);
    }
  });

  test('en un teléfono chico (320 px) tampoco hay scroll horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const { ruta } of RUTAS) {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await sinDesborde(page);
    }
  });
});

test('la navegación principal lleva a cada sección y marca la actual', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  for (const [enlace, url] of [
    ['Rutina', '/rutina'],
    ['Comidas', '/comidas'],
    ['Progreso', '/progreso'],
    ['Plan', '/plan'],
    ['Hoy', '/'],
  ] as const) {
    await nav.getByRole('link', { name: enlace }).click();
    await expect(page).toHaveURL(url);
    await expect(nav.getByRole('link', { name: enlace })).toHaveAttribute('aria-current', 'page');
  }
});

test('en el celular, deslizar el dedo por la barra abre la pestaña donde se suelta', async ({ page, context, isMobile }) => {
  test.skip(!isMobile, 'Gesto con el dedo: solo en el celular');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  const centro = async (nombre: string) => {
    const c = (await nav.getByRole('link', { name: nombre, exact: true }).boundingBox())!;
    return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  };
  const cdp = await context.newCDPSession(page);
  const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const deslizar = async (desde: string, hasta: string, alFinal: (x: number, y: number) => Promise<void>) => {
    const a = await centro(desde);
    const b = await centro(hasta);
    await toque('touchStart', a.x, a.y);
    for (let i = 1; i <= 10; i++) {
      await toque('touchMove', a.x + ((b.x - a.x) * i) / 10, a.y);
      await page.waitForTimeout(20);
    }
    await alFinal(b.x, b.y);
  };

  // De Hoy a Progreso sin levantar el dedo: al soltar, abre Progreso.
  await deslizar('Hoy', 'Progreso', (x, y) => toque('touchEnd', x, y));
  await expect(page).toHaveURL('/progreso');
  await expect(nav.getByRole('link', { name: 'Progreso' })).toHaveAttribute('aria-current', 'page');

  // Si el dedo se aleja de la barra antes de soltar, no cambia de pestaña.
  await deslizar('Progreso', 'Rutina', async (x, y) => {
    for (let i = 1; i <= 4; i++) await toque('touchMove', x, y - 50 * i);
    await toque('touchEnd', x, y - 200);
  });
  await page.waitForTimeout(300);
  await expect(page).toHaveURL('/progreso');
  await expect(nav.getByRole('link', { name: 'Progreso' })).toHaveAttribute('data-activa', 'true');
  await expect(nav.getByRole('link', { name: 'Rutina' })).not.toHaveAttribute('data-activa');
});

test('el enlace "Saltar al contenido" lleva el foco al contenido', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Prueba de teclado: solo en escritorio');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  const saltar = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(saltar).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenido')).toBeFocused();
});

test('una dirección que no existe muestra la página 404', async ({ page }) => {
  await page.goto('/no-existe');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Hoy|inicio/i }).first()).toBeVisible();
  await accesible(page);
});

test('el día de rutina inexistente no rompe la app', async ({ page }) => {
  await page.goto('/rutina/no-existe');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('una fecha inválida o futura en Comidas no rompe la app', async ({ page }) => {
  await page.goto('/comidas/2026-99-99');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/comidas/2030-01-01');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('el tema se cambia a mano, queda guardado y puede volver a seguir al sistema', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-tema', 'claro');

  await page.getByRole('button', { name: 'Pasar a modo oscuro' }).click();
  await expect(html).toHaveAttribute('data-tema', 'oscuro');
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', '#000000');
  await accesible(page);

  // Se recuerda al volver a abrir (lo aplica public/tema.js antes de pintar).
  await page.reload();
  await expect(html).toHaveAttribute('data-tema', 'oscuro');

  await page.goto('/ajustes');
  const apariencia = page.getByRole('radiogroup', { name: 'Apariencia' });
  await expect(apariencia.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
  await apariencia.getByRole('radio', { name: 'Automático' }).check();
  await expect(html).toHaveAttribute('data-tema', 'claro');

  // En automático acompaña al sistema cuando cambia.
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveAttribute('data-tema', 'oscuro');
  await expect(page.getByRole('button', { name: 'Pasar a modo claro' })).toBeVisible();
});
