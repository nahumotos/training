import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as EventoPuntero, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Icono } from '../../componentes/Icono';
import { lugarAlArrastrar, type FilaOrden } from '../../dominio/rutina';
import estilos from './Rutina.module.css';

// Reordenar los bloques de ejercicios de un día, como en las listas del iPhone: se arrastra
// desde las tres rayitas. Al empezar, la lista se compacta (solo el nombre de cada bloque) para
// que el arrastre sea corto. Sin arrastrar, se puede mover con las flechas de cada fila o con las
// teclas ↑ y ↓ sobre las rayitas.

interface Arrastre {
  id: string;
  pointerId: number;
  y0: number;
  yUlt: number;
  movido: boolean;
  soltando: boolean;
  filas: FilaOrden[] | null;
  desde: number;
  hasta: number;
  /** Centro del bloque arrastrado al medir (en el documento). */
  ancla: number;
  separacion: number;
}

const UMBRAL = 6;
/** Cerca de los bordes, la página se desplaza sola (contando lo que queda fijo arriba y la barra de abajo). */
const ZONA = 90;

function bordes(): { arriba: number; abajo: number } {
  const fijos = [...document.querySelectorAll<HTMLElement>('[data-fijo-arriba], header')].map((el) => el.getBoundingClientRect().bottom);
  const nav = document.querySelector<HTMLElement>('nav[aria-label="Principal"]')?.getBoundingClientRect();
  const finTabla = nav && nav.top > window.innerHeight / 2 ? nav.top : window.innerHeight;
  return { arriba: Math.max(0, ...fijos.filter((b) => b < window.innerHeight / 2)) + ZONA, abajo: finTabla - ZONA };
}

const reducido = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Arrastre de los bloques de la lista. Mientras dura, los bloques se mueven directamente en el DOM
 * (sin volver a dibujar React en cada movimiento); al soltar, el orden nuevo se aplica de una vez.
 */
export function useArrastreOrden({
  listaRef,
  alEmpezar,
  alSoltar,
}: {
  listaRef: RefObject<HTMLElement | null>;
  alEmpezar: () => void;
  alSoltar: (desde: number, hasta: number) => void;
}) {
  const [activo, setActivo] = useState(false);
  const ref = useRef<Arrastre | null>(null);
  const ignorarClic = useRef(false);
  const avisos = useRef({ alEmpezar, alSoltar });
  useEffect(() => {
    avisos.current = { alEmpezar, alSoltar };
  });

  useEffect(() => {
    const lista = listaRef.current;
    if (!activo || !lista) return;
    let cuadro = 0;
    let espera = 0;
    let limites = { arriba: ZONA, abajo: window.innerHeight - ZONA };
    const bloques = () => [...lista.querySelectorAll<HTMLElement>('[data-bloque]')];
    const medirFilas = () =>
      bloques().map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.dataset.bloque!, top: r.top + window.scrollY, alto: r.height };
      });

    const limpiar = () => {
      lista.removeAttribute('data-arrastrando');
      for (const el of bloques()) {
        el.style.transform = '';
        el.removeAttribute('data-arrastrado');
        el.removeAttribute('data-soltando');
      }
    };

    const pintar = (a: Arrastre) => {
      const centro = a.yUlt + window.scrollY;
      const r = lugarAlArrastrar(a.filas!, a.desde, a.separacion, centro);
      a.hasta = r.hasta;
      for (const el of bloques()) {
        const id = el.dataset.bloque!;
        if (id === a.id) el.style.transform = `translateY(${centro - a.ancla}px) scale(1.02)`;
        else el.style.transform = r.correr[id] ? `translateY(${r.correr[id]}px)` : '';
      }
    };

    // Con la lista ya compacta, se mide y se deja el bloque arrastrado debajo del dedo.
    const medir = (a: Arrastre) => {
      const fila = medirFilas().find((f) => f.id === a.id);
      if (!fila) return;
      window.scrollBy(0, fila.top - window.scrollY + fila.alto / 2 - a.yUlt);
      const filas = medirFilas();
      a.filas = filas;
      a.desde = filas.findIndex((f) => f.id === a.id);
      a.hasta = a.desde;
      a.ancla = filas[a.desde]!.top + filas[a.desde]!.alto / 2;
      a.separacion = filas.length > 1 ? Math.max(0, filas[1]!.top - filas[0]!.top - filas[0]!.alto) : 0;
      bloques()[a.desde]?.setAttribute('data-arrastrado', '');
      limites = bordes();
    };

    // Cada cuadro: medir cuando la lista ya está compacta, desplazar cerca de los bordes y pintar.
    const paso = () => {
      const a = ref.current;
      if (a?.movido && !a.soltando) {
        if (!a.filas && lista.hasAttribute('data-ordenando')) medir(a);
        if (a.filas) {
          const y = a.yUlt;
          const { arriba, abajo } = limites;
          let v = 0;
          if (y < arriba) v = -Math.ceil(Math.min(1, (arriba - y) / ZONA) * 14);
          else if (y > abajo) v = Math.ceil(Math.min(1, (y - abajo) / ZONA) * 14);
          if (v) window.scrollBy(0, v);
          pintar(a);
        }
      }
      cuadro = requestAnimationFrame(paso);
    };

    const quitar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };

    function mover(e: PointerEvent) {
      const a = ref.current;
      if (!a || e.pointerId !== a.pointerId) return;
      a.yUlt = e.clientY;
      if (!a.movido) {
        if (Math.abs(e.clientY - a.y0) < UMBRAL) return;
        a.movido = true;
        lista!.setAttribute('data-arrastrando', '');
        avisos.current.alEmpezar();
      }
      if (e.cancelable) e.preventDefault();
    }

    function soltar(e: PointerEvent) {
      const a = ref.current;
      if (!a || e.pointerId !== a.pointerId) return;
      quitar();
      const terminar = () => {
        limpiar();
        ref.current = null;
        setActivo(false);
      };
      if (e.type === 'pointercancel' || !a.movido || !a.filas) {
        if (a.movido) ignorarClic.current = true;
        terminar();
        return;
      }
      ignorarClic.current = true;
      a.soltando = true;
      const { desde, hasta, filas } = a;
      const propia = filas[desde]!;
      const destino = hasta > desde ? filas[hasta]!.top + filas[hasta]!.alto - propia.alto : hasta < desde ? filas[hasta]!.top : propia.top;
      const fin = () => {
        // Sin transiciones: el orden nuevo y las posiciones finales se ven en el mismo cuadro.
        lista!.removeAttribute('data-arrastrando');
        if (hasta !== desde) flushSync(() => avisos.current.alSoltar(desde, hasta));
        terminar();
      };
      if (reducido()) fin();
      else {
        // Se acomoda en su lugar y recién ahí cambia el orden.
        const el = bloques()[desde];
        el?.setAttribute('data-soltando', '');
        if (el) el.style.transform = `translateY(${destino - propia.top}px)`;
        espera = window.setTimeout(fin, 180);
      }
    }

    window.addEventListener('pointermove', mover, { passive: false });
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    cuadro = requestAnimationFrame(paso);
    return () => {
      quitar();
      cancelAnimationFrame(cuadro);
      window.clearTimeout(espera);
    };
  }, [activo, listaRef]);

  const empezar = (e: EventoPuntero<HTMLElement>, id: string) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || ref.current) return;
    e.preventDefault();
    ref.current = {
      id,
      pointerId: e.pointerId,
      y0: e.clientY,
      yUlt: e.clientY,
      movido: false,
      soltando: false,
      filas: null,
      desde: 0,
      hasta: 0,
      ancla: 0,
      separacion: 0,
    };
    setActivo(true);
  };

  /** Un toque sin arrastrar lo maneja el clic; después de arrastrar, el clic se ignora. */
  const consumirClic = () => {
    const ignorar = ignorarClic.current;
    ignorarClic.current = false;
    return ignorar;
  };

  return { empezar, consumirClic };
}

/** Las tres rayitas (y, mientras se ordena, las flechas para mover sin arrastrar). */
export function ControlesOrden({
  idBloque,
  nombre,
  posicion,
  total,
  ordenando,
  idAyuda,
  alPresionar,
  alTocar,
  alMover,
}: {
  idBloque: string;
  nombre: string;
  posicion: number;
  total: number;
  ordenando: boolean;
  idAyuda: string;
  alPresionar: (e: EventoPuntero<HTMLButtonElement>) => void;
  alTocar: () => void;
  alMover: (delta: -1 | 1) => void;
}) {
  const teclas = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp' && posicion > 1) {
      e.preventDefault();
      alMover(-1);
    } else if (e.key === 'ArrowDown' && posicion < total) {
      e.preventDefault();
      alMover(1);
    }
  };
  return (
    <div className={estilos.controlesOrden}>
      {ordenando && (
        <>
          <button type="button" className={estilos.flechaOrden} aria-label={`Subir ${nombre}`} disabled={posicion === 1} onClick={() => alMover(-1)}>
            <Icono nombre="arriba" tam={20} />
          </button>
          <button type="button" className={estilos.flechaOrden} aria-label={`Bajar ${nombre}`} disabled={posicion === total} onClick={() => alMover(1)}>
            <Icono nombre="abajo" tam={20} />
          </button>
        </>
      )}
      <button
        type="button"
        className={estilos.asa}
        aria-label={`Mover ${nombre}`}
        aria-describedby={idAyuda}
        data-asa={idBloque}
        onPointerDown={alPresionar}
        onClick={alTocar}
        onKeyDown={teclas}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Icono nombre="rayitas" tam={22} />
      </button>
    </div>
  );
}
