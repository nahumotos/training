import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { EnlaceDeslizante } from '../../app/EnlaceDeslizante';
import { MiniaturaAnimacion, PanelAnimacion, SinAnimacion } from '../../componentes/Animacion';
import { Icono } from '../../componentes/Icono';
import { DIAS_HISTORIAL } from '../../config';
import { sumarDias } from '../../dominio/fechas';
import { bloquesDelDia, diaPorId, esOrdenOriginal, idSesion, mover, seriesHechas, totalSeries } from '../../dominio/rutina';
import type { Calentamiento, DiaRutina, Ejercicio, NotaEjercicio, SerieHecha, Sesion } from '../../dominio/tipos';
import { useAvisos } from '../../estado/Avisos';
import { useDatos } from '../../estado/Proveedor';
import { usePantallaEncendida, useTemporizador } from '../../estado/Temporizador';
import { Cargando } from '../../app/Estados';
import { useHoy, useNotas, useSesiones, useTitulo } from '../../estado/hooks';
import { NoEncontrada } from '../NoEncontrada';
import { ControlesOrden, useArrastreOrden } from './Ordenar';
import { TarjetaEjercicio } from './TarjetaEjercicio';
import estilos from './Rutina.module.css';

const CLAVE_CALOR = 'libreta-calor-abierto';

function leerCalorAbierto(): boolean {
  try {
    return localStorage.getItem(CLAVE_CALOR) === '1';
  } catch {
    return false;
  }
}

export function DiaRutinaPantalla() {
  const { diaId = '' } = useParams();
  const { rutina, perfilCargado } = useDatos();
  const dia = rutina ? diaPorId(rutina, diaId) : undefined;
  useTitulo(dia ? dia.nombre : 'Rutina');
  // Sin rutina elegida, se elige primero (una vez que llegó el perfil: al abrir la app puede tardar).
  if (!rutina) return perfilCargado ? <Navigate to="/rutina" replace /> : <Cargando />;
  if (!dia) return <NoEncontrada />;
  return <DiaRutinaContenido dia={dia} />;
}

/** Lista de movimientos con foto (entrada en calor o lo de «Para terminar»). */
function ListaMovimientos({
  items,
  idBase,
  abierta,
  alTocar,
}: {
  items: Calentamiento[];
  idBase: string;
  abierta: string | null;
  alTocar: (id: string | null) => void;
}) {
  return (
    <ul className={estilos.calor}>
      {items.map((c, i) => {
        const idPanel = `${idBase}-${i}`;
        const estaAbierta = abierta === idPanel;
        return (
          <li key={c.n}>
            <div className={estilos.filaCalor}>
              {c.img ? (
                <MiniaturaAnimacion img={c.img} nombre={c.n} abierta={estaAbierta} idPanel={idPanel} alTocar={() => alTocar(estaAbierta ? null : idPanel)} />
              ) : (
                <SinAnimacion />
              )}
              <div className={estilos.textoCalor}>
                <b>{c.n}</b>
                {c.nota && <span className="tenue">{c.nota}</span>}
              </div>
              <span className={`${estilos.dosis} num`}>{c.dosis}</span>
            </div>
            {c.img && estaAbierta && <PanelAnimacion img={c.img} nombre={c.n} id={idPanel} leyenda="Posición inicial y final del movimiento." />}
          </li>
        );
      })}
    </ul>
  );
}

function DiaRutinaContenido({ dia }: { dia: DiaRutina }) {
  const hoy = useHoy();
  const navegar = useNavigate();
  const { almacen, perfil, perfilCargado } = useDatos();
  const { avisar } = useAvisos();
  const temporizador = useTemporizador();
  const [notas, notasCargadas] = useNotas();
  const [sesiones, sesionesCargadas] = useSesiones(sumarDias(hoy, -DIAS_HISTORIAL));
  // Hasta tener lo guardado no se puede marcar: si no, una sesión nueva pisaría la existente.
  const listo = notasCargadas && sesionesCargadas;
  const [calorAbierto, setCalorAbierto] = useState(leerCalorAbierto);
  const [animacionAbierta, setAnimacionAbierta] = useState<string | null>(null);
  const [confirmarReinicio, setConfirmarReinicio] = useState(false);
  // Cambia al reiniciar el día: las tarjetas de ejercicio arrancan de cero.
  const [ronda, setRonda] = useState(0);

  // Orden de los ejercicios: el propio de la cuenta (o el de la rutina). Lo que se mueve acá se ve
  // al instante y se guarda en el perfil.
  const [ordenando, setOrdenando] = useState(false);
  const [ordenLocal, setOrdenLocal] = useState<string[] | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const idAyudaOrden = useId();
  const listaRef = useRef<HTMLDivElement>(null);
  const ordenGuardado = perfil.orden?.[dia.id];
  const lista = useMemo(() => bloquesDelDia(dia, ordenLocal ?? ordenGuardado), [dia, ordenLocal, ordenGuardado]);
  const nombreBloque = (k: number) =>
    lista[k]!.ejercicios.length > 1 ? `la superserie ${lista[k]!.ejercicios.map((e) => e.n).join(' y ')}` : lista[k]!.ejercicios[0]!.n;

  const moverBloque = (desde: number, hasta: number, enfocar = false) => {
    if (desde === hasta || hasta < 0 || hasta >= lista.length) return;
    const nuevos = mover(
      lista.map((b) => b.id),
      desde,
      hasta,
    );
    const nombre = nombreBloque(desde);
    setOrdenLocal(nuevos);
    setAnuncio(`${nombre.charAt(0).toUpperCase()}${nombre.slice(1)}: posición ${hasta + 1} de ${lista.length}.`);
    const orden = { ...perfil.orden };
    if (esOrdenOriginal(dia, nuevos)) delete orden[dia.id];
    else orden[dia.id] = nuevos;
    void almacen.guardarPerfil({ ...perfil, orden: Object.keys(orden).length ? orden : undefined }).catch(() => undefined);
    // Con el teclado, el foco sigue en las rayitas del bloque movido.
    if (enfocar) requestAnimationFrame(() => listaRef.current?.querySelector<HTMLElement>(`[data-asa="${nuevos[hasta]}"]`)?.focus());
  };

  const ordenOriginal = () => {
    setOrdenLocal(bloquesDelDia(dia).map((b) => b.id));
    const orden = { ...perfil.orden };
    delete orden[dia.id];
    void almacen.guardarPerfil({ ...perfil, orden: Object.keys(orden).length ? orden : undefined }).catch(() => undefined);
    setAnuncio('Volvió el orden de la rutina.');
  };

  // Al entrar a ordenar con un toque, la lista se achica: el bloque tocado queda donde estaba el dedo.
  const anclaToque = useRef<{ id: string; top: number } | null>(null);
  useLayoutEffect(() => {
    const ancla = anclaToque.current;
    if (!ordenando || !ancla) return;
    anclaToque.current = null;
    const asa = listaRef.current?.querySelector<HTMLElement>(`[data-asa="${ancla.id}"]`);
    if (asa) window.scrollBy(0, asa.getBoundingClientRect().top - ancla.top);
  }, [ordenando]);

  const { empezar, consumirClic } = useArrastreOrden({
    listaRef,
    alEmpezar: () => setOrdenando(true),
    alSoltar: (desde, hasta) => moverBloque(desde, hasta),
  });

  const controles = (k: number) => (
    <ControlesOrden
      idBloque={lista[k]!.id}
      nombre={nombreBloque(k)}
      posicion={k + 1}
      total={lista.length}
      ordenando={ordenando}
      idAyuda={idAyudaOrden}
      alPresionar={(e) => empezar(e, lista[k]!.id)}
      alTocar={() => {
        if (consumirClic() || ordenando) return;
        const asa = listaRef.current?.querySelector<HTMLElement>(`[data-asa="${lista[k]!.id}"]`);
        anclaToque.current = asa ? { id: lista[k]!.id, top: asa.getBoundingClientRect().top } : null;
        setOrdenando(true);
      }}
      alMover={(delta) => moverBloque(k, k + delta, true)}
    />
  );

  const id = idSesion(hoy, dia.id);
  const sesion = useMemo(() => sesiones.find((s) => s.id === id) ?? null, [sesiones, id]);
  const hechas = seriesHechas(sesion);
  const total = totalSeries(dia);
  const enCurso = hechas > 0 && !sesion?.fin;

  usePantallaEncendida(enCurso);

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_CALOR, calorAbierto ? '1' : '0');
    } catch {
      /* preferencia opcional */
    }
  }, [calorAbierto]);

  const guardarSerie = (ex: Ejercicio, indice: number, serie: SerieHecha | null) => {
    const base: Sesion = sesion ?? { id, dia: dia.id, fecha: hoy, inicio: new Date().toISOString(), fin: null, ejercicios: {} };
    const lista = [...(base.ejercicios[ex.id] ?? [])];
    while (lista.length < ex.s) lista.push(null);
    lista[indice] = serie;
    const nueva: Sesion = { ...base, fin: null, ejercicios: { ...base.ejercicios, [ex.id]: lista } };
    void almacen.guardarSesion(nueva).catch(() => undefined);

    if (serie) {
      // El último peso usado queda como el peso de trabajo del ejercicio.
      const nota = notas[ex.id];
      if (serie.peso !== null && nota?.peso !== serie.peso) {
        void almacen.guardarNota(ex.id, { peso: serie.peso, nota: nota?.nota ?? '', actualizado: new Date().toISOString() }).catch(() => undefined);
      }
      if (ex.desc > 0) temporizador.iniciar(ex.desc, ex.n);
    }
  };

  const guardarNota = (ex: Ejercicio, n: NotaEjercicio) => {
    void almacen.guardarNota(ex.id, n).catch(() => undefined);
    avisar('Nota guardada');
  };

  /** Borra las series marcadas hoy en este día (por si se cargó o se terminó sin querer). */
  const reiniciar = () => {
    if (!sesion) return;
    const copia = sesion;
    void almacen.borrarSesion(sesion.id).catch(() => undefined);
    temporizador.detener();
    setConfirmarReinicio(false);
    setRonda((r) => r + 1);
    avisar('Borraste las series de hoy', {
      accion: {
        texto: 'Deshacer',
        hacer: () =>
          void almacen
            .guardarSesion(copia)
            .then(() => setRonda((r) => r + 1))
            .catch(() => undefined),
      },
    });
  };

  const terminar = () => {
    if (!sesion) return;
    void almacen.guardarSesion({ ...sesion, fin: new Date().toISOString() }).catch(() => undefined);
    temporizador.detener();
    avisar(`Entrenamiento guardado: ${hechas} de ${total} series`);
    navegar('/rutina');
  };

  return (
    <div className="pila pantalla">
      <EnlaceDeslizante to="/rutina" paso="atras" className={estilos.volver}>
        <Icono nombre="izquierda" tam={16} />
        Mi rutina
      </EnlaceDeslizante>
      <header className="cabecera">
        <p className="ceja">{dia.dia}</p>
        <h1>
          Día {dia.num}: {dia.nombre}
        </h1>
        <p className="sub">{dia.foco}</p>
        <ul className={estilos.metaDia}>
          <li>
            <Icono nombre="rutina" tam={18} />
            {dia.ex.length} ejercicios
          </li>
          <li>
            <Icono nombre="series" tam={18} />
            {total} series
          </li>
          <li>
            <Icono nombre="reloj" tam={18} />
            {dia.duracion}
          </li>
        </ul>
      </header>
      <div className={estilos.progresoFijo} data-tipo={dia.tipo} data-fijo-arriba>
        <div
          className={estilos.avance}
          role="progressbar"
          aria-label="Series hechas hoy"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={hechas}
          aria-valuetext={`${hechas} de ${total}`}
        >
          <span style={{ transform: `scaleX(${total ? hechas / total : 0})` }} />
        </div>
        <p className="num">{hechas ? `${hechas} de ${total} series hechas hoy` : 'Marcá cada serie al terminarla: arranca el descanso y queda guardada.'}</p>
      </div>

      <details className="tarjeta desplegable" open={calorAbierto} onToggle={(e) => setCalorAbierto(e.currentTarget.open)}>
        <summary>
          <span>
            Entrada en calor <span className="tenue">· 8–10 min</span>
          </span>
          <Icono nombre="abajo" />
        </summary>
        <ListaMovimientos items={dia.calor} idBase={`calor-${dia.id}`} abierta={animacionAbierta} alTocar={setAnimacionAbierta} />
      </details>

      <div className={`fila-titulo ${estilos.cabLista}`}>
        <h2>{ordenando ? 'Ordenar' : 'Principal'}</h2>
        {ordenando ? (
          <div className={estilos.botonesOrden}>
            {!esOrdenOriginal(
              dia,
              lista.map((b) => b.id),
            ) && (
              <button type="button" className="boton chico" onClick={ordenOriginal}>
                Orden original
              </button>
            )}
          </div>
        ) : (
          <span className="tenue num">{total} series efectivas</span>
        )}
      </div>
      <p id={idAyudaOrden} className="solo-lector">
        Arrastrá las rayitas para cambiar el orden, o usá las flechas arriba y abajo del teclado.
      </p>
      <p className="solo-lector" role="status">
        {anuncio}
      </p>

      {listo ? (
        <>
          <div className={estilos.lista} key={ronda} ref={listaRef} data-ordenando={ordenando || undefined}>
            {lista.map((b, k) =>
              b.ejercicios.length > 1 ? (
                <section key={b.id} data-bloque={b.id} className={estilos.superserie} aria-label={`Superserie ${b.etiquetas.join(' y ')}`}>
                  <div className={estilos.cabSuperserie}>
                    <p className={estilos.leyendaSuperserie}>
                      <b>Superserie</b> {ordenando ? '' : 'Alterná una serie de cada uno; el descanso va después del par.'}
                    </p>
                    {perfilCargado && controles(k)}
                  </div>
                  {b.ejercicios.map((ex, i) => (
                    <TarjetaEjercicio
                      key={ex.id}
                      ex={ex}
                      etiqueta={b.etiquetas[i]!}
                      sesion={sesion}
                      sesiones={sesiones}
                      nota={notas[ex.id]}
                      alMarcar={(indice, serie) => guardarSerie(ex, indice, serie)}
                      alGuardarNota={(n) => guardarNota(ex, n)}
                      compacta={ordenando}
                    />
                  ))}
                </section>
              ) : (
                <div key={b.id} data-bloque={b.id} className={estilos.bloque}>
                  <TarjetaEjercicio
                    ex={b.ejercicios[0]!}
                    etiqueta={b.etiquetas[0]!}
                    sesion={sesion}
                    sesiones={sesiones}
                    nota={notas[b.ejercicios[0]!.id]}
                    alMarcar={(indice, serie) => guardarSerie(b.ejercicios[0]!, indice, serie)}
                    alGuardarNota={(n) => guardarNota(b.ejercicios[0]!, n)}
                    compacta={ordenando}
                    controles={perfilCargado ? controles(k) : undefined}
                  />
                </div>
              ),
            )}
          </div>

          {ordenando &&
            // Flota sobre la barra de abajo: siempre a mano, aunque la lista quede más arriba. Va en el
            // body porque la pantalla tiene una animación con transform (que cambia lo que es «fijo»).
            createPortal(
              <button type="button" className={`boton primario ${estilos.listoOrden}`} onClick={() => setOrdenando(false)}>
                <Icono nombre="check" tam={20} />
                Listo
              </button>,
              document.body,
            )}

          {dia.final?.length ? (
            <section className="tarjeta" aria-labelledby={`final-${dia.id}`}>
              <h2 id={`final-${dia.id}`} className="titulo-seccion">
                Para terminar
              </h2>
              <ListaMovimientos items={dia.final} idBase={`final-${dia.id}`} abierta={animacionAbierta} alTocar={setAnimacionAbierta} />
            </section>
          ) : null}

          {hechas > 0 && (
            <div className={estilos.cierre}>
              <button type="button" className="boton primario ancho" onClick={terminar}>
                {sesion?.fin ? 'Volver a la rutina' : 'Terminar entrenamiento'}
              </button>
              {confirmarReinicio ? (
                <div className={estilos.confirmarReinicio} role="group" aria-label="Reiniciar el día">
                  <p>
                    {hechas === 1 ? 'Se borra la serie' : `Se borran las ${hechas} series`} que marcaste hoy en {dia.nombre} y el día deja de contar como
                    entrenamiento hecho.
                  </p>
                  <div className={estilos.botonesReinicio}>
                    <button type="button" className="boton peligro" onClick={reiniciar}>
                      Borrar las series
                    </button>
                    <button type="button" className="boton" onClick={() => setConfirmarReinicio(false)}>
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="boton ancho" onClick={() => setConfirmarReinicio(true)}>
                  Reiniciar el día
                </button>
              )}
            </div>
          )}
          <p className={estilos.credito}>
            Fotos de los ejercicios:{' '}
            <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener noreferrer">
              Free Exercise DB
            </a>
            , de dominio público. Las máquinas pueden ser distintas a las de tu gimnasio: fijate en el movimiento.
          </p>
        </>
      ) : (
        <Cargando enLinea />
      )}
    </div>
  );
}
