import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Icono, type NombreIcono } from '../componentes/Icono';
import { NOMBRE_APP } from '../config';
import type { Seccion } from '../dominio/tipos';
import { useDatos } from '../estado/Proveedor';
import { elegirTema, useTema } from '../estado/tema';
import estilos from './Marco.module.css';

const SECCIONES: { a: string; texto: string; icono: NombreIcono; seccion: Seccion; fin?: boolean }[] = [
  { a: '/', texto: 'Hoy', icono: 'hoy', seccion: 'rutina', fin: true },
  { a: '/rutina', texto: 'Rutina', icono: 'rutina', seccion: 'rutina' },
  { a: '/comidas', texto: 'Comidas', icono: 'comidas', seccion: 'comidas' },
  { a: '/progreso', texto: 'Progreso', icono: 'progreso', seccion: 'progreso' },
  { a: '/plan', texto: 'Plan', icono: 'plan', seccion: 'plan' },
];

function EstadoConexion() {
  const { sync } = useDatos();
  if (!sync.enLinea) {
    return (
      <span className={estilos.estado} data-tipo="sin-senal">
        <Icono nombre="sinSenal" tam={16} />
        Sin conexión · se guarda en el teléfono
      </span>
    );
  }
  if (sync.pendientes > 0) {
    return (
      <span className={estilos.estado} data-tipo="guardando">
        Guardando…
      </span>
    );
  }
  return null;
}

/** Pasa de claro a oscuro y al revés. Para volver a seguir al sistema: Ajustes → Apariencia. */
function BotonTema() {
  const { tema } = useTema();
  const oscuro = tema === 'oscuro';
  return (
    <button
      type="button"
      className={estilos.icono}
      onClick={() => elegirTema(oscuro ? 'claro' : 'oscuro')}
      aria-label={oscuro ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}
    >
      <Icono nombre={oscuro ? 'sol' : 'luna'} />
      <span className={estilos.textoRiel}>{oscuro ? 'Modo claro' : 'Modo oscuro'}</span>
    </button>
  );
}

export function Marco({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { acceso, puede } = useDatos();
  const principal = useRef<HTMLElement>(null);
  const primerRender = useRef(true);
  // Pestaña activa, para la pastilla que se desliza detrás (en Ajustes o Administración no hay).
  // Al tocar una pestaña la pastilla sale enseguida, sin esperar a que cargue la pantalla nueva.
  const [tocada, setTocada] = useState<{ i: number; desde: string } | null>(null);
  const activa =
    tocada?.desde === pathname ? tocada.i : SECCIONES.findIndex((s) => (s.fin ? pathname === s.a : pathname === s.a || pathname.startsWith(`${s.a}/`)));

  // Al cambiar de pantalla: arriba de todo y el foco en el contenido (para lectores de pantalla).
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    principal.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className={estilos.marco}>
      <a href="#contenido" className={estilos.saltar}>
        Saltar al contenido
      </a>
      <header className={estilos.superior}>
        <Link to="/" className={estilos.marca}>
          <span className={estilos.disco} aria-hidden="true" />
          {NOMBRE_APP}
        </Link>
        <EstadoConexion />
        <div className={estilos.herramientas}>
          <BotonTema />
          {acceso.admin && (
            <NavLink to="/admin" className={estilos.icono} aria-label="Administración">
              <Icono nombre="personas" />
              <span className={estilos.textoRiel}>Administración</span>
            </NavLink>
          )}
          <NavLink to="/ajustes" className={estilos.icono} aria-label="Ajustes">
            <Icono nombre="ajustes" />
            <span className={estilos.textoRiel}>Ajustes</span>
          </NavLink>
        </div>
      </header>
      <nav className={estilos.nav} aria-label="Principal">
        <span className={estilos.pastilla} aria-hidden="true" data-oculta={activa < 0 || undefined} style={{ '--i': Math.max(activa, 0) } as CSSProperties} />
        {SECCIONES.map((s, i) => {
          const bloqueada = !puede(s.seccion);
          return (
            <NavLink
              key={s.a}
              to={s.a}
              end={s.fin}
              className={estilos.enlace}
              data-bloqueada={bloqueada || undefined}
              // Se ve elegida desde el toque (aria-current sigue a la pantalla que se muestra).
              data-activa={activa === i || undefined}
              onClick={() => setTocada({ i, desde: pathname })}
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
      <main id="contenido" ref={principal} tabIndex={-1} className={estilos.principal}>
        {children}
      </main>
    </div>
  );
}
