import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as EventoPuntero } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icono, type NombreIcono } from '../componentes/Icono';
import type { Seccion } from '../dominio/tipos';
import { useDatos } from '../estado/Proveedor';
import estilos from './Marco.module.css';

// La barra de pestañas, como la del iPhone: una pastilla de color marca la pestaña elegida.
// - Al apoyar el dedo en una pestaña, la pastilla va hacia ahí enseguida (sin esperar a soltar),
//   se agranda un poco mientras el dedo sigue apoyado y se estira mientras viaja.
// - Se puede deslizar el dedo por la barra: la pastilla lo sigue y, al soltar, abre esa pestaña.
// - El ícono elegido da un salto al recibir la pastilla.
// Con «reducir movimiento», la pastilla aparece en su lugar con un fundido y nada salta.

const SECCIONES: { a: string; texto: string; icono: NombreIcono; seccion: Seccion; fin?: boolean }[] = [
  { a: '/', texto: 'Hoy', icono: 'hoy', seccion: 'rutina', fin: true },
  { a: '/rutina', texto: 'Rutina', icono: 'rutina', seccion: 'rutina' },
  { a: '/comidas', texto: 'Comidas', icono: 'comidas', seccion: 'comidas' },
  { a: '/progreso', texto: 'Progreso', icono: 'progreso', seccion: 'progreso' },
  { a: '/plan', texto: 'Plan', icono: 'plan', seccion: 'plan' },
];

/** Movimiento del dedo (en px) a partir del cual un toque pasa a ser un deslizamiento. */
const UMBRAL = 8;
/** Si el dedo se aleja más que esto de la barra, se cancela (como en el iPhone). */
const MARGEN = 48;

const reducido = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Dónde está la pastilla: en una pestaña (i) o, si no hay destino, en la pestaña de la pantalla. */
interface Toque {
  i: number | null;
  /** El dedo (o el botón del mouse) sigue apoyado. */
  abajo: boolean;
}

interface Arrastre {
  id: number;
  x0: number;
  y0: number;
  i: number;
  movido: boolean;
  fuera: boolean;
}

/** La pestaña más cercana a un punto de la pantalla. */
function pestanaCercana(nav: HTMLElement, x: number, y: number): number {
  let mejor = -1;
  let distancia = Infinity;
  for (const el of nav.querySelectorAll<HTMLElement>('[data-pestana]')) {
    const r = el.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < distancia) {
      distancia = d;
      mejor = Number(el.dataset.pestana);
    }
  }
  return mejor;
}

/** En el celular las pestañas van en fila; en la computadora, una debajo de la otra. */
function enFila(nav: HTMLElement | null): boolean {
  const [a, b] = nav?.querySelectorAll<HTMLElement>('[data-pestana]') ?? [];
  return !a || !b || Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 4;
}

const segunRuta = (pathname: string) =>
  SECCIONES.findIndex((s) => (s.fin ? pathname === s.a : pathname === s.a || pathname.startsWith(`${s.a}/`)));

export function Pestanas() {
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const { puede } = useDatos();
  const nav = useRef<HTMLElement>(null);
  const gota = useRef<HTMLSpanElement>(null);
  const arrastre = useRef<Arrastre | null>(null);
  const ignorarClic = useRef(false);
  const espera = useRef(0);

  // Pestaña tocada: la pastilla sale enseguida, sin esperar a que cargue la pantalla nueva.
  const [tocada, setTocada] = useState<{ i: number; desde: string } | null>(null);
  const [toque, setToque] = useState<Toque | null>(null);
  const activa = tocada?.desde === pathname ? tocada.i : segunRuta(pathname);
  // En Ajustes o Administración no hay pestaña elegida: la pastilla se oculta.
  const lugar = toque?.i ?? activa;
  const abajo = toque?.abajo ?? false;

  // De dónde viene la pastilla: si estaba oculta, aparece en su lugar sin viajar.
  const [previo, setPrevio] = useState({ lugar, venia: lugar });
  if (previo.lugar !== lugar) setPrevio({ lugar, venia: previo.lugar });
  const venia = previo.venia;
  const aparece = lugar >= 0 && venia < 0;

  // Mientras viaja, la pastilla se estira hacia donde va (más, cuanto más lejos).
  useEffect(() => {
    const el = gota.current;
    if (!el || lugar < 0 || venia < 0 || lugar === venia || typeof el.animate !== 'function') return;
    if (reducido()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      return;
    }
    const d = Math.min(Math.abs(lugar - venia), 3);
    const largo = (1 + 0.18 * d).toFixed(3);
    const ancho = (1 - 0.08 * d).toFixed(3);
    el.animate([{ scale: '1 1' }, { scale: enFila(nav.current) ? `${largo} ${ancho}` : `${ancho} ${largo}`, offset: 0.3 }, { scale: '1 1' }], {
      duration: 520,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
    });
  }, [lugar, venia]);

  // Con el dedo apoyado: la pastilla lo sigue por la barra y, al soltar, abre esa pestaña.
  useEffect(() => {
    if (!abajo) return;
    const mover = (e: PointerEvent) => {
      const a = arrastre.current;
      const barra = nav.current;
      if (!a || !barra || e.pointerId !== a.id) return;
      if (!a.movido && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < UMBRAL) return;
      a.movido = true;
      const r = barra.getBoundingClientRect();
      a.fuera = e.clientX < r.left - MARGEN || e.clientX > r.right + MARGEN || e.clientY < r.top - MARGEN || e.clientY > r.bottom + MARGEN;
      if (!a.fuera) a.i = pestanaCercana(barra, e.clientX, e.clientY);
      setToque({ i: a.fuera ? null : a.i, abajo: true });
    };
    const soltar = (e: PointerEvent) => {
      const a = arrastre.current;
      if (!a || e.pointerId !== a.id) return;
      arrastre.current = null;
      if (e.type === 'pointercancel' || a.fuera) {
        setToque(null);
        return;
      }
      if (!a.movido) {
        // Un toque: lo abre el enlace (clic). La pastilla espera ahí; si el clic no llega, vuelve.
        setToque({ i: a.i, abajo: false });
        espera.current = window.setTimeout(() => setToque(null), 400);
        return;
      }
      // Deslizó el dedo: se abre la pestaña donde lo soltó.
      ignorarClic.current = true;
      window.setTimeout(() => {
        ignorarClic.current = false;
      }, 400);
      const s = SECCIONES[a.i];
      setTocada({ i: a.i, desde: pathname });
      setToque(null);
      if (s && pathname !== s.a) navegar(s.a);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    return () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
  }, [abajo, pathname, navegar]);

  useEffect(() => () => window.clearTimeout(espera.current), []);

  const apoyar = (e: EventoPuntero<HTMLElement>) => {
    // Con un dedo ya apoyado, un segundo dedo no cuenta. (Si quedó uno viejo sin soltar, se reemplaza.)
    if ((e.pointerType === 'mouse' && e.button !== 0) || (arrastre.current && abajo)) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-pestana]');
    if (!el) return;
    const i = Number(el.dataset.pestana);
    window.clearTimeout(espera.current);
    arrastre.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, i, movido: false, fuera: false };
    setToque({ i, abajo: true });
  };

  return (
    <nav ref={nav} className={estilos.nav} aria-label="Principal" onPointerDown={apoyar}>
      <span
        className={estilos.pastilla}
        aria-hidden="true"
        data-oculta={lugar < 0 || undefined}
        data-aparece={aparece || undefined}
        style={{ '--i': lugar >= 0 ? lugar : Math.max(venia, 0) } as CSSProperties}
      >
        <span className={estilos.lente} data-apretada={(abajo && toque?.i != null) || undefined}>
          <span ref={gota} className={estilos.gota} />
        </span>
      </span>
      {SECCIONES.map((s, i) => {
        const bloqueada = !puede(s.seccion);
        return (
          <NavLink
            key={s.a}
            to={s.a}
            end={s.fin}
            className={estilos.enlace}
            draggable={false}
            data-pestana={i}
            data-bloqueada={bloqueada || undefined}
            // Se ve elegida donde está la pastilla, desde el toque (aria-current sigue a la pantalla que se muestra).
            data-activa={lugar === i || undefined}
            data-apretada={(abajo && toque?.i === i) || undefined}
            onClick={(e) => {
              if (ignorarClic.current) {
                ignorarClic.current = false;
                e.preventDefault();
                return;
              }
              window.clearTimeout(espera.current);
              arrastre.current = null;
              setTocada({ i, desde: pathname });
              setToque(null);
            }}
          >
            <span className={estilos.iconoNav}>
              <Icono nombre={s.icono} />
              {bloqueada && (
                <span className={estilos.candado} aria-hidden="true">
                  <Icono nombre="candado" tam={12} />
                </span>
              )}
            </span>
            <span>
              {s.texto}
              {bloqueada && <span className="solo-lector"> (no habilitado)</span>}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
}
