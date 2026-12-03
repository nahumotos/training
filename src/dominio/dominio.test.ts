import { describe, expect, it } from 'vitest';
import { diaVacio, estadoKcal, macrosDe, proporciones, proximaComida, recientes, totalesDia } from './comidas';
import { diferenciaDias, esFechaIso, fechaLarga, lunesDe, rotuloSemana, sumarDias } from './fechas';
import { leerNumero, num, reloj } from './formato';
import { faltanMetas, macrosSugeridos, OBJETIVOS_INICIALES, perfilInicial, validarObjetivos, validarPerfil } from './perfil';
import { mejoresSeries, promedioHora, resumenSemana, textoResumen, textoSerie } from './progreso';
import { PLANTILLAS, RUTINA_PERSONAL, RUTINAS, textoDescanso } from '../datos/plantillas';
import { EJERCICIOS } from '../datos/ejercicios';
import { puede, sanearSecciones } from './acceso';
import {
  diasHechosEnSemana,
  listaDias,
  queTocaHoy,
  sugerencia,
  sugerirRutinas,
  textoSemana,
  totalConBarra,
  ultimaVez,
  valoresIniciales,
  diaPorId,
  bloquesDelDia,
  esOrdenOriginal,
  lugarAlArrastrar,
  mover,
} from './rutina';
import { ErrorImportacion, sanearDia, sanearExportacion, sanearItem, sanearPerfil, sanearSesion } from './saneo';
import type { Dia, ItemComida, Sesion } from './tipos';

const O = OBJETIVOS_INICIALES;
const R = RUTINA_PERSONAL;

function item(p: Partial<ItemComida> = {}): ItemComida {
  return { id: 'x', n: 'Algo', por: '1', q: 1, p: 10, c: 5, g: 2, k: 100, src: 'lib', ...p };
}

function sesion(fecha: string, dia: string, ej: Sesion['ejercicios'], inicio = `${fecha}T10:00:00.000Z`): Sesion {
  return { id: `${fecha}_${dia}`, dia, fecha, inicio, fin: null, ejercicios: ej };
}

describe('fechas', () => {
  it('valida fechas reales', () => {
    expect(esFechaIso('2026-11-09')).toBe(true);
    expect(esFechaIso('2026-02-30')).toBe(false);
    expect(esFechaIso('9/11/2026')).toBe(false);
  });
  it('calcula lunes y diferencias, también entre meses', () => {
    expect(lunesDe('2026-11-12')).toBe('2026-11-09');
    expect(lunesDe('2026-11-15')).toBe('2026-11-09'); // domingo
    expect(lunesDe('2026-11-09')).toBe('2026-11-09');
    expect(sumarDias('2026-11-30', 1)).toBe('2026-12-01');
    expect(diferenciaDias('2026-11-09', '2026-12-06')).toBe(27);
  });
  it('escribe fechas en español', () => {
    expect(fechaLarga('2026-11-12')).toBe('jueves 12 de noviembre');
    expect(rotuloSemana('2026-11-09')).toBe('Semana del 9 al 15 de noviembre');
    expect(rotuloSemana('2026-11-30')).toBe('Semana del 30 de noviembre al 6 de diciembre');
  });
});

describe('formato', () => {
  it('usa coma decimal y punto de miles', () => {
    expect(num(1234.5, 1)).toBe('1.234,5');
    expect(leerNumero('7,5')).toBe(7.5);
    expect(leerNumero(' ')).toBeNull();
    expect(leerNumero('abc')).toBeNull();
    expect(reloj(95)).toBe('1:35');
  });
});

describe('comidas', () => {
  it('suma macros por cantidad y marca los totales parciales', () => {
    const m = macrosDe([item({ q: 2 }), item({ c: null, g: null, q: 1 })]);
    expect(m.p).toBe(30);
    expect(m.k).toBe(300);
    expect(m.c).toBe(10);
    expect(m.parcial).toBe(true);
  });

  it('cuenta comidas con proteína desde el umbral y sin extras', () => {
    const d = diaVacio('2026-11-12');
    d.comidas.desayuno = [item({ p: 10 })];
    d.comidas.almuerzo = [item({ p: 9.9 })];
    d.comidas.extras = [item({ p: 50 })];
    const t = totalesDia(d, 10);
    expect(t.comidasConProteina).toBe(1);
    expect(t.p).toBeCloseTo(69.9);
    expect(t.conComida).toBe(true);
  });

  it('informa el estado de las calorías', () => {
    expect(estadoKcal(1500, O)).toEqual({ tipo: 'faltan', cuanto: 900 });
    expect(estadoKcal(2400, O)).toEqual({ tipo: 'rango' });
    expect(estadoKcal(2600, O)).toEqual({ tipo: 'arriba', cuanto: 100 });
  });

  it('sugiere la comida que corresponde a la hora', () => {
    const d = diaVacio('2026-11-12');
    expect(proximaComida(d, new Date(2026, 10, 12, 7, 0))?.id).toBe('desayuno');
    expect(proximaComida(d, new Date(2026, 10, 12, 13, 0))?.id).toBe('almuerzo');
    d.comidas.almuerzo = [item()];
    expect(proximaComida(d, new Date(2026, 10, 12, 13, 0))?.id).toBe('desayuno');
    expect(proximaComida(d, new Date(2026, 10, 12, 20, 0))?.id).toBe('cena');
  });

  it('ordena recientes por frecuencia', () => {
    const a = diaVacio('2026-11-10');
    a.comidas.desayuno = [item({ n: 'Café', ref: 'cafe' }), item({ n: 'Tostada', ref: 'tostada' })];
    const b = diaVacio('2026-11-11');
    b.comidas.desayuno = [item({ n: 'Café', ref: 'cafe', q: 2 })];
    const r = recientes([a, b]);
    expect(r.map((x) => x.n)).toEqual(['Café', 'Tostada']);
    expect(r[0]?.q).toBe(2);
  });

  it('calcula proporciones que suman 100', () => {
    const p = proporciones({ p: 41, c: 80, g: 53 });
    expect(p).not.toBeNull();
    expect(p!.p + p!.c + p!.g).toBe(100);
    expect(proporciones({ p: 0, c: 0, g: 0 })).toBeNull();
  });
});

describe('perfil', () => {
  const campos = (nombre: string, inicio: string) => validarPerfil(nombre, inicio, '2026-11-16').map((e) => e.campo);

  it('acepta nombres reales (o ninguno) y rechaza números o textos largos', () => {
    for (const n of ['', 'Nahu', 'Nahuel Alejo', 'María José', "D'Angelo", 'Ana-Lía']) expect(campos(n, '2026-11-09')).toEqual([]);
    for (const n of ['21 313123 123', 'Nahu2', '!!', 'a'.repeat(31)]) expect(campos(n, '2026-11-09')).toEqual(['nombre']);
  });

  it('acepta el inicio de la rutina entre 2020 y dentro de un año', () => {
    expect(campos('Nahu', '2020-01-01')).toEqual([]);
    expect(campos('Nahu', '2027-11-16')).toEqual([]);
    for (const f of ['2019-12-31', '2027-11-17', '9999-12-01', '2026-02-30', '']) expect(campos('Nahu', f)).toEqual(['inicio']);
    expect(validarPerfil('Nahu', '9999-12-01', '2026-11-16')[0]?.mensaje).toBe('Elegí una fecha entre el 1/1/2020 y el 16/11/2027.');
  });
});

describe('objetivos', () => {
  it('acepta los de base y rechaza rangos incoherentes', () => {
    expect(validarObjetivos(O)).toEqual([]);
    const mal = structuredClone(O);
    mal.proteina.obj = 200;
    mal.kcal = { min: 2500, max: 2300 };
    const errores = validarObjetivos(mal).map((e) => e.campo);
    expect(errores).toContain('proteina.rango');
    expect(errores).toContain('kcal');
  });

  it('las cuentas nuevas arrancan sin metas; los perfiles anteriores ya las tienen', () => {
    expect(faltanMetas({ ...perfilInicial(), objetivosPropios: false })).toBe(true);
    expect(faltanMetas({ ...perfilInicial(), objetivosPropios: true })).toBe(false);
    expect(faltanMetas(perfilInicial())).toBe(false);
    expect(sanearPerfil({ nombre: 'Ana', objetivosPropios: false }).objetivosPropios).toBe(false);
    expect(sanearPerfil({ nombre: 'Ana', objetivosPropios: 'no' }).objetivosPropios).toBeUndefined();
    expect('objetivosPropios' in sanearPerfil({ nombre: 'Nahu' })).toBe(false);
  });

  it('calcula hidratos y grasas a partir de las calorías y la proteína', () => {
    const m = macrosSugeridos({ min: 2300, max: 2500 }, 130);
    expect(m.grasas).toEqual({ min: 64, max: 83 });
    expect(m.hidratos).toEqual({ min: 258, max: 351 });
    // Lo calculado siempre pasa la validación junto con las calorías y la proteína.
    const o = { ...O, kcal: { min: 1600, max: 1800 }, proteina: { obj: 110, min: 100, max: 120 }, ...macrosSugeridos({ min: 1600, max: 1800 }, 110) };
    expect(validarObjetivos(o)).toEqual([]);
    // Con poca energía y mucha proteína, los hidratos no quedan negativos.
    expect(macrosSugeridos({ min: 900, max: 1000 }, 300).hidratos.min).toBe(0);
  });
});

describe('saneo', () => {
  it('descarta alimentos inválidos y acota valores', () => {
    expect(sanearItem({ n: '', p: 1, k: 1 })).toBeNull();
    expect(sanearItem({ n: 'Algo', p: 'x', k: 1 })).toBeNull();
    const it = sanearItem({ n: 'Algo', p: 10, k: 100, q: 99, c: -1, src: 'raro' });
    expect(it).toMatchObject({ n: 'Algo', q: 1, c: null, src: 'manual' });
  });

  it('arma un día válido aunque los datos estén rotos', () => {
    const d = sanearDia('2026-11-12', { comidas: { cena: [{ n: 'Bife', p: 50, k: 400 }, 'basura'] }, agua: -5, energia: 9, acosto: '25:00', peso: '67,5' });
    expect(d.comidas.cena).toHaveLength(1);
    expect(d.comidas.desayuno).toEqual([]);
    expect(d.agua).toBe(0);
    expect(d.energia).toBeNull();
    expect(d.acosto).toBe('');
    expect(d.peso).toBeNull();
  });

  it('vuelve a los objetivos del plan si los guardados son incoherentes', () => {
    const p = sanearPerfil({ nombre: 'Nahu', inicioRutina: '2026-11-09', objetivos: { kcal: { min: 3000, max: 100 } } });
    expect(p.nombre).toBe('Nahu');
    expect(p.objetivos).toEqual(O);
  });

  it('sanea sesiones y conserva las series pendientes como null', () => {
    const s = sanearSesion('2026-11-09_torso-a', {
      dia: 'torso-a',
      fecha: '2026-11-09',
      inicio: 'x',
      ejercicios: { 'press-banca': [{ peso: 5, reps: 10 }, null, { reps: 'x' }] },
    });
    expect(s?.ejercicios['press-banca']).toEqual([{ peso: 5, reps: 10, t: '' }, null, null]);
  });

  it('rechaza archivos que no son exportaciones', () => {
    expect(() => sanearExportacion({ hola: 1 })).toThrow(ErrorImportacion);
    expect(() => sanearExportacion({ formato: 'libreta', version: 2 })).toThrow(ErrorImportacion);
    const e = sanearExportacion({
      formato: 'libreta',
      version: 1,
      dias: [{ fecha: '2026-10-28', agua: 500 }, { fecha: 'mal' }],
      alimentos: [{ id: 'a', n: 'Panqueques', p: 4.6, k: 80 }],
    });
    expect(e.dias).toHaveLength(1);
    expect(e.alimentos[0]?.n).toBe('Panqueques');
    expect(e.perfil).toBeNull();
  });
});

describe('rutina', () => {
  it('dice qué toca cada día', () => {
    expect(queTocaHoy('2026-11-05', '2026-11-09', [], R)).toEqual({ tipo: 'antes', inicio: '2026-11-09' });
    const lunes = queTocaHoy('2026-11-09', '2026-11-09', [], R);
    expect(lunes.tipo === 'entreno' && lunes.dia.id).toBe('torso-a');
    expect(queTocaHoy('2026-11-11', '2026-11-09', [], R)).toMatchObject({ tipo: 'descanso', domingo: false });
    expect(queTocaHoy('2026-11-15', '2026-11-09', [], R)).toMatchObject({ tipo: 'descanso', domingo: true });
  });

  it('el sábado sugiere los días que faltaron en la semana', () => {
    const hechas = [sesion('2026-11-09', 'torso-a', { 'press-banca': [{ peso: 5, reps: 10, t: '' }] }), sesion('2026-11-10', 'pierna-a', { hack: [null] })];
    const r = queTocaHoy('2026-11-14', '2026-11-09', hechas, R);
    expect(r.tipo).toBe('comodin');
    if (r.tipo === 'comodin') expect(r.pendientes.map((d) => d.id)).toEqual(['pierna-a', 'torso-b', 'pierna-b']);
    expect([...diasHechosEnSemana(hechas, '2026-11-09')]).toEqual(['torso-a']);
  });

  it('calcula el total con barra solo cuando corresponde', () => {
    expect(totalConBarra(7.5, 'lado-barra')).toBe(35);
    expect(totalConBarra(10, 'lado')).toBeNull();
  });

  it('aplica la doble progresión', () => {
    const banca = diaPorId(R, 'torso-a')!.ex[0]!;
    const s = (reps: number) => ({ peso: 5, reps, t: '' });
    expect(sugerencia(banca, [s(10), s(10), s(10)])).toBe('subir');
    expect(sugerencia(banca, [s(10), s(10), s(9)])).toBe('mas-reps');
    expect(sugerencia(banca, [s(10), s(10)])).toBe('mas-reps');
  });

  it('toma la última vez y arma los valores iniciales', () => {
    const banca = diaPorId(R, 'torso-a')!.ex[0]!;
    const sesiones = [
      sesion('2026-11-09', 'torso-a', { 'press-banca': [{ peso: 5, reps: 10, t: '' }, { peso: 5, reps: 9, t: '' }, null] }),
      sesion('2026-11-16', 'torso-a', { 'press-banca': [null, null, null] }),
    ];
    const u = ultimaVez('press-banca', sesiones, '2026-11-16_torso-a');
    expect(u?.fecha).toBe('2026-11-09');
    expect(valoresIniciales(banca, u, undefined)).toEqual([
      { peso: 5, repsPrevias: 10 },
      { peso: 5, repsPrevias: 9 },
      { peso: 5, repsPrevias: null },
    ]);
    // Sin una vez anterior ni peso anotado, el peso arranca vacío (no se propone el del plan).
    expect(valoresIniciales(banca, null, undefined)[0]).toEqual({ peso: null, repsPrevias: null });
    expect(valoresIniciales(banca, null, { peso: 7.5, nota: '', actualizado: '' })[0]?.peso).toBe(7.5);
  });
});

describe('progreso', () => {
  it('promedia horas de dormir que cruzan la medianoche', () => {
    expect(promedioHora(['23:30', '00:30'])).toBe('00:00');
    expect(promedioHora(['08:00', '09:00'], 0)).toBe('08:30');
    expect(promedioHora([])).toBeNull();
  });

  it('elige la mejor serie por peso y después por repeticiones', () => {
    const s = [
      sesion('2026-11-09', 'torso-a', {
        'press-banca': [
          { peso: 5, reps: 10, t: '' },
          { peso: 7.5, reps: 8, t: '' },
          { peso: 7.5, reps: 9, t: '' },
        ],
      }),
    ];
    expect(mejoresSeries('press-banca', s)).toEqual([{ fecha: '2026-11-09', peso: 7.5, reps: 9 }]);
    expect(textoSerie({ unidad: 'lado-barra' }, { peso: 7.5, reps: 9 })).toBe('7,5 kg por lado × 9 (total 35 kg)');
    // Peso corporal con peso agregado opcional.
    expect(textoSerie({ unidad: 'lastre' }, { peso: 20, reps: 12 })).toBe('20 kg extra × 12');
    expect(textoSerie({ unidad: 'lastre' }, { peso: null, reps: 15 })).toBe('15 reps');
  });

  it('arma el resumen semanal', () => {
    const d1: Dia = diaVacio('2026-11-09');
    d1.comidas.desayuno = [item({ p: 30, k: 500 })];
    d1.comidas.almuerzo = [item({ p: 50, k: 900 })];
    d1.comidas.merienda = [item({ p: 10, k: 300 })];
    d1.comidas.cena = [item({ p: 40, k: 800 })];
    d1.pasos = 6000;
    d1.acosto = '23:00';
    d1.levanto = '08:00';
    d1.molestias = 'hombro derecho 2/10';
    const d2: Dia = { ...diaVacio('2026-11-10'), peso: 67.4 };
    const ses = [sesion('2026-11-09', 'torso-a', { 'press-banca': [{ peso: 5, reps: 10, t: '' }] })];
    const r = resumenSemana('2026-11-09', [d1, d2], ses, O, '2026-11-12', R);
    expect(r.entrenamientos).toMatchObject({ hechos: 1, total: 4, dias: ['Torso A'], faltaron: ['Pierna A'] });
    expect(r.diasCargados).toBe(1);
    expect(r.diasConProteina).toBe(1);
    expect(r.diasCuatroComidas).toBe(1);
    expect(r.pasosProm).toBe(6000);
    expect(r.ultimoPeso).toEqual({ fecha: '2026-11-10', valor: 67.4 });
    const texto = textoResumen(r, 'Me costó la merienda', O);
    expect(texto).toContain('Entrenamientos: 1 de 4 (Torso A)');
    expect(texto).toContain('Faltaron: Pierna A');
    expect(texto).toContain('Press de banca con barra: 5 kg por lado × 10 (total 30 kg)');
    expect(texto).toContain('QUÉ ME COSTÓ: Me costó la merienda');
    expect(texto).toContain('Sueño promedio: de 23:00 a 08:00');
  });

  it('una semana sin datos se resume sin frases a medias', () => {
    const r = resumenSemana('2026-11-09', [], [], O, '2026-11-12', R);
    const texto = textoResumen(r, '', O);
    expect(texto).toContain('Promedio por día cargado: sin datos');
    expect(texto).toContain('QUÉ ME COSTÓ: sin completar');
    expect(texto).not.toMatch(/sin datos de proteína/);
  });

  it('sin Comidas, el resumen es solo del entrenamiento', () => {
    const r = resumenSemana('2026-11-09', [], [], O, '2026-11-12', R);
    const texto = textoResumen(r, 'Poco tiempo', O, false);
    expect(texto).toContain('ENTRENAMIENTO');
    expect(texto).not.toContain('COMIDA');
    expect(texto).not.toContain('Pasos');
    expect(texto).toContain('QUÉ ME COSTÓ: Poco tiempo');
  });
});

/** Las fotos que hay en public/ejercicios (chico y grande). */
const FOTOS = new Set(Object.keys(import.meta.glob('../../public/ejercicios/*/*.webp')));

describe('rutinas armadas', () => {
  const todas = [RUTINA_PERSONAL, ...PLANTILLAS];

  it('cada rutina es coherente: días únicos, ids válidos y ejercicios de la biblioteca', () => {
    const idsDias = new Set<string>();
    for (const r of todas) {
      expect(r.dias).toHaveLength(r.frecuencia);
      expect(new Set(r.dias.map((d) => d.dow)).size, r.id).toBe(r.dias.length);
      for (const d of r.dias) {
        // El id del día va en el id del entrenamiento guardado (reglas de Firestore).
        expect(d.id, r.id).toMatch(/^[a-z0-9-]{1,20}$/);
        expect(idsDias.has(d.id), d.id).toBe(false);
        idsDias.add(d.id);
        expect(d.ex.length, d.id).toBeGreaterThan(2);
        expect(new Set(d.ex.map((e) => e.id)).size, d.id).toBe(d.ex.length);
        for (const e of d.ex) {
          expect(EJERCICIOS[e.id], e.id).toBeDefined();
          expect(e.r[0], e.id).toBeLessThanOrEqual(e.r[1]);
          expect(e.s, e.id).toBeGreaterThan(0);
        }
      }
    }
    expect(Object.keys(RUTINAS)).toHaveLength(todas.length);
  });

  it('se puede anotar peso en todo ejercicio que se haga con peso', () => {
    // Sin columna de peso quedan solo los que no se cargan con peso. Los de peso corporal que sí se
    // pueden cargar (puente de glúteo, dominadas…) usan «lastre»: peso opcional.
    const SIN_PESO = new Set(['plancha', 'crunch', 'elev-rodillas', 'flexiones', 'escaladores']);
    for (const r of todas)
      for (const d of r.dias)
        for (const e of d.ex) {
          if (e.unidad === 'corporal') expect(SIN_PESO.has(e.id), `${d.id}: ${e.n} sin columna de peso`).toBe(true);
          expect(e.unidad, `${d.id}: ${e.id}`).toBe((r.id === 'fase1' ? e : EJERCICIOS[e.id])!.unidad);
        }
    for (const id of ['puente-gluteo', 'hiperextensiones', 'dominadas', 'fondos']) expect(EJERCICIOS[id]?.unidad, id).toBe('lastre');
  });

  it('las fotos de ejercicios y de la entrada en calor existen, y no queda texto del seguimiento personal', () => {
    for (const r of PLANTILLAS)
      for (const d of r.dias) {
        for (const img of [...d.ex.map((e) => e.img), ...[...d.calor, ...(d.final ?? [])].flatMap((c) => (c.img ? [c.img] : []))])
          for (const t of ['chico', 'grande'])
            for (const i of [0, 1]) expect(FOTOS.has(`../../public/ejercicios/${t}/${img}-${i}.webp`), `${d.id}: ${img}`).toBe(true);
        for (const e of d.ex) expect(e.aviso ?? '', e.id).not.toMatch(/revisión semanal/);
      }
  });

  it('incluye la rutina de hipertrofia de 3 días del gimnasio, tal como la daban', () => {
    const h = RUTINAS['hipertrofia-3']!;
    expect(sugerirRutinas(PLANTILLAS, 3, 'musculo').principales.map((r) => r.id)).toContain('hipertrofia-3');
    expect(h.dias.map((d) => d.nombre)).toEqual(['Pecho y tríceps', 'Pierna completa', 'Espalda, hombro y bíceps']);
    const series = (id: string) => h.dias.flatMap((d) => d.ex).find((e) => e.id === id);
    expect(series('press-banca')).toMatchObject({ s: 4, r: [10, 12] });
    expect(series('press-declinado-mancuernas')).toMatchObject({ s: 3, r: [10, 10], porBrazo: true });
    expect(series('triceps-polea')).toMatchObject({ s: 3, r: [12, 15] });
    expect(series('aductores')).toMatchObject({ s: 3, r: [15, 15] });
    expect(series('elev-lateral-doblado')).toMatchObject({ s: 3, r: [12, 12] });
    expect(h.dias.map((d) => d.ex.length)).toEqual([5, 5, 6]);
    expect(h.dias.map((d) => d.calor.map((c) => c.dosis))).toEqual([
      ['3 × 12', '3 × 12', '3 × 12'],
      ['2 × 16', '2 × 12', '2 × 16'],
      ['3 × 16', '3 × 16', '3 × 16'],
    ]);
  });

  it('hay rutinas para cada objetivo y para cada cantidad de días', () => {
    for (const o of ['musculo', 'fuerza', 'forma', 'gluteos'] as const)
      expect(
        PLANTILLAS.some((p) => p.objetivos.includes(o)),
        o,
      ).toBe(true);
    for (const n of [2, 3, 4, 5, 6])
      expect(
        PLANTILLAS.some((p) => p.frecuencia === n),
        String(n),
      ).toBe(true);
  });

  it('sugiere por días y objetivo, o la más parecida si no hay', () => {
    const tres = sugerirRutinas(PLANTILLAS, 3, 'gluteos');
    expect(tres.exactas).toBe(true);
    expect(tres.principales.map((r) => r.id)).toEqual(['gluteos-3']);
    expect(tres.otras.every((r) => r.frecuencia === 3 && !r.objetivos.includes('gluteos'))).toBe(true);
    const seis = sugerirRutinas(PLANTILLAS, 6, 'gluteos');
    expect(seis.exactas).toBe(false);
    expect(seis.principales.map((r) => r.id)).toEqual(['gluteos-4']);
    // La rutina personal nunca se ofrece.
    expect(sugerirRutinas([RUTINA_PERSONAL, ...PLANTILLAS], 4, 'musculo').principales.map((r) => r.id)).not.toContain('fase1');
  });

  it('dice qué toca con cualquier rutina y sugiere lo que faltó el día de comodín', () => {
    const fb3 = RUTINAS['full-body-3']!;
    expect(queTocaHoy('2026-11-18', '2026-11-16', [], fb3)).toMatchObject({ tipo: 'entreno', dia: { id: 'fb3-b' } });
    expect(queTocaHoy('2026-11-17', '2026-11-16', [], fb3)).toMatchObject({ tipo: 'descanso', consejo: fb3.descanso });
    const hecha = [sesion('2026-11-16', 'fb3-a', { 'sentadilla-barra': [{ peso: 20, reps: 8, t: '' }] })];
    const sabado = queTocaHoy('2026-11-21', '2026-11-16', hecha, fb3);
    expect(sabado.tipo === 'comodin' && sabado.pendientes.map((d) => d.id)).toEqual(['fb3-b', 'fb3-c']);
    // Seis días: el domingo es descanso y no hay comodín.
    expect(queTocaHoy('2026-11-22', '2026-11-16', [], RUTINAS['ppl-6']!)).toMatchObject({ tipo: 'descanso', domingo: true });
  });

  it('el resumen de la semana cuenta solo los días de la rutina actual', () => {
    const fb3 = RUTINAS['full-body-3']!;
    const ses = [
      sesion('2026-11-16', 'fb3-a', { 'sentadilla-barra': [{ peso: 20, reps: 8, t: '' }] }),
      sesion('2026-11-16', 'torso-a', { 'press-banca': [{ peso: 5, reps: 8, t: '' }] }),
    ];
    const r = resumenSemana('2026-11-16', [], ses, O, '2026-11-19', fb3);
    expect(r.entrenamientos).toMatchObject({ hechos: 1, total: 3, faltaron: ['Full body B'] });
  });

  it('describe la semana y el descanso en palabras', () => {
    expect(listaDias([5, 1, 3])).toBe('lunes, miércoles y viernes');
    expect(textoSemana(RUTINA_PERSONAL)).toBe('Lunes, martes, jueves y viernes; sábado, comodín.');
    expect(textoSemana(RUTINAS['ppl-6']!)).toBe('Lunes, martes, miércoles, jueves, viernes y sábado.');
    expect([0, 45, 60, 90, 120, 150, 180].map(textoDescanso)).toEqual(['Sin pausa', '45 s', '1 min', '1,5 min', '2 min', '2–3 min', '3 min']);
  });
});

describe('acceso', () => {
  it('Rutina siempre; lo demás según la cuenta', () => {
    const nueva = { admin: false, anterior: false, secciones: [] };
    expect(puede(nueva, 'rutina')).toBe(true);
    expect(puede(nueva, 'comidas')).toBe(false);
    expect(puede({ ...nueva, secciones: ['comidas'] }, 'comidas')).toBe(true);
    expect(puede({ ...nueva, admin: true }, 'plan')).toBe(true);
    expect(puede({ ...nueva, anterior: true }, 'progreso')).toBe(true);
  });

  it('limpia las secciones guardadas', () => {
    expect(sanearSecciones(['plan', 'rutina', 'comidas', 'x', 'plan'])).toEqual(['comidas', 'plan']);
    expect(sanearSecciones('comidas')).toEqual([]);
  });

  it('el perfil guarda la rutina elegida y distingue los perfiles anteriores', () => {
    expect(sanearPerfil({ nombre: 'Ana', rutina: 'full-body-3' }).rutina).toBe('full-body-3');
    expect(sanearPerfil({ nombre: 'Ana', rutina: null }).rutina).toBeNull();
    expect(sanearPerfil({ nombre: 'Ana', rutina: '<script>' }).rutina).toBeNull();
    expect('rutina' in sanearPerfil({ nombre: 'Nahu' })).toBe(false);
  });
});

describe('orden propio de los ejercicios', () => {
  const torsoB = diaPorId(RUTINA_PERSONAL, 'torso-b')!;

  it('agrupa las superseries en un bloque y numera según la posición', () => {
    const b = bloquesDelDia(torsoB);
    expect(b).toHaveLength(7);
    expect(b[5]!.etiquetas).toEqual(['6a', '6b']);
    expect(b[5]!.ejercicios).toHaveLength(2);
    expect(
      esOrdenOriginal(
        torsoB,
        b.map((x) => x.id),
      ),
    ).toBe(true);
  });

  it('aplica el orden guardado; lo que no está en él va al final', () => {
    const ids = bloquesDelDia(torsoB).map((x) => x.id);
    const orden = mover(ids, 5, 0);
    const b = bloquesDelDia(torsoB, orden);
    expect(b[0]!.ejercicios.map((e) => e.n)).toEqual(['Elevación lateral', 'Face pull en polea']);
    expect(b[0]!.etiquetas).toEqual(['1a', '1b']);
    expect(b[1]!.etiquetas).toEqual(['2']);
    expect(esOrdenOriginal(torsoB, orden)).toBe(false);
    // Un orden viejo con ids que ya no están y le faltan bloques.
    const parcial = bloquesDelDia(torsoB, ['no-existe', ids[2]!]);
    expect(parcial[0]!.id).toBe(ids[2]);
    expect(parcial.slice(1).map((x) => x.id)).toEqual(ids.filter((id) => id !== ids[2]));
  });

  it('mover no cambia la lista original y respeta los bordes', () => {
    const l = ['a', 'b', 'c'];
    expect(mover(l, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(mover(l, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(mover(l, 1, 9)).toEqual(['a', 'c', 'b']);
    expect(l).toEqual(['a', 'b', 'c']);
  });

  it('al arrastrar, calcula el lugar y cuánto se corren los demás', () => {
    const filas = [
      { id: 'a', top: 0, alto: 60 },
      { id: 'b', top: 70, alto: 60 },
      { id: 'c', top: 140, alto: 100 },
      { id: 'd', top: 250, alto: 60 },
    ];
    // Sin pasar la mitad de la siguiente, queda en su lugar.
    expect(lugarAlArrastrar(filas, 0, 10, 90)).toEqual({ hasta: 0, correr: {} });
    // Bajando «a» más allá de la mitad de «c»: «b» y «c» suben lo que ocupa «a».
    expect(lugarAlArrastrar(filas, 0, 10, 200)).toEqual({ hasta: 2, correr: { b: -70, c: -70 } });
    // Subiendo «d» hasta arriba: los demás bajan.
    expect(lugarAlArrastrar(filas, 3, 10, 5)).toEqual({ hasta: 0, correr: { a: 70, b: 70, c: 70 } });
  });

  it('el orden guardado se sanea', () => {
    const p = sanearPerfil({ nombre: 'Ana', orden: { 'torso-b': ['elev-lateral', 'elev-lateral', 5, '<x>'], 'DÍA MALO': ['a'], vacio: [] } });
    expect(p.orden).toEqual({ 'torso-b': ['elev-lateral'] });
    expect('orden' in sanearPerfil({ nombre: 'Ana', orden: 'nada' })).toBe(false);
  });
});
