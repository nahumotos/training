import { aIso, deIso, esFechaIso } from './fechas';
import type { Objetivos, Perfil } from './tipos';

/**
 * Objetivos de base de las cuentas anteriores al registro abierto que nunca guardaron los suyos.
 * Las cuentas nuevas no los ven: ponen sus propias metas (ver faltanMetas).
 */
export const OBJETIVOS_INICIALES: Objetivos = {
  proteina: { obj: 130, min: 120, max: 140 },
  kcal: { min: 2300, max: 2500 },
  hidratos: { min: 270, max: 320 },
  grasas: { min: 60, max: 75 },
  agua: 1750,
  umbralComida: 10,
};

export const INICIO_RUTINA_INICIAL = '2026-11-09';

/** Gramos de proteína desde los que una comida cuenta como «con proteína». */
export const UMBRAL_COMIDA_INICIAL = 10;

/** La cuenta todavía no puso sus metas (cuentas nuevas). Los perfiles anteriores, sin el campo, ya las tienen. */
export function faltanMetas(p: Perfil): boolean {
  return p.objetivosPropios === false;
}

/**
 * Hidratos y grasas a partir de las calorías y la proteína, para quien no los completa:
 * grasas entre el 25 y el 30 % de las calorías y los hidratos, lo que queda.
 */
export function macrosSugeridos(kcal: { min: number; max: number }, proteina: number): Pick<Objetivos, 'hidratos' | 'grasas'> {
  const gMin = Math.round((kcal.min * 0.25) / 9);
  const gMax = Math.round((kcal.max * 0.3) / 9);
  const hMin = Math.max(0, Math.round((kcal.min - proteina * 4 - gMax * 9) / 4));
  const hMax = Math.max(hMin, Math.round((kcal.max - proteina * 4 - gMin * 9) / 4));
  return { hidratos: { min: hMin, max: hMax }, grasas: { min: gMin, max: gMax } };
}

export function perfilInicial(): Perfil {
  return {
    nombre: '',
    inicioRutina: INICIO_RUTINA_INICIAL,
    objetivos: structuredClone(OBJETIVOS_INICIALES),
  };
}

export interface ErrorValidacion {
  campo: string;
  mensaje: string;
}

/** Largo máximo del nombre (se usa en el saludo de Hoy). */
export const LARGO_NOMBRE = 30;
/** Fecha más temprana aceptada para el inicio de la rutina. */
export const INICIO_MINIMO = '2020-01-01';

/** Fecha más tardía aceptada para el inicio de la rutina: dentro de un año. */
export function inicioMaximo(hoy: string): string {
  const d = deIso(hoy);
  d.setFullYear(d.getFullYear() + 1);
  return aIso(d);
}

const dma = (iso: string) => {
  const d = deIso(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

/**
 * Revisa el nombre (opcional: solo letras, espacios y signos de nombres como el apóstrofo
 * o el guion) y la fecha de inicio de la rutina (entre 2020 y dentro de un año).
 * Devuelve la lista de problemas (vacía si están bien).
 */
export function validarPerfil(nombre: string, inicio: string, hoy: string): ErrorValidacion[] {
  const e: ErrorValidacion[] = [];
  const n = nombre.trim();
  if (n.length > LARGO_NOMBRE || (n && !/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(n))) {
    e.push({ campo: 'nombre', mensaje: `El nombre va solo con letras y espacios, hasta ${LARGO_NOMBRE} caracteres.` });
  }
  const max = inicioMaximo(hoy);
  if (!esFechaIso(inicio)) {
    e.push({ campo: 'inicio', mensaje: 'Elegí una fecha válida.' });
  } else if (inicio < INICIO_MINIMO || inicio > max) {
    e.push({ campo: 'inicio', mensaje: `Elegí una fecha entre el ${dma(INICIO_MINIMO)} y el ${dma(max)}.` });
  }
  return e;
}

/** Revisa que los objetivos sean coherentes. Devuelve la lista de problemas (vacía si están bien). */
export function validarObjetivos(o: Objetivos): ErrorValidacion[] {
  const e: ErrorValidacion[] = [];
  const entero = (v: number) => Number.isFinite(v) && Number.isInteger(v);
  const fuera = (v: number, min: number, max: number) => !entero(v) || v < min || v > max;

  if (fuera(o.proteina.obj, 40, 400)) e.push({ campo: 'proteina.obj', mensaje: 'La proteína objetivo tiene que estar entre 40 y 400 g.' });
  if (fuera(o.proteina.min, 20, 400) || fuera(o.proteina.max, 20, 450)) {
    e.push({ campo: 'proteina.rango', mensaje: 'El rango de proteína tiene que estar entre 20 y 450 g.' });
  } else if (!(o.proteina.min <= o.proteina.obj && o.proteina.obj <= o.proteina.max)) {
    e.push({ campo: 'proteina.rango', mensaje: 'La proteína objetivo tiene que quedar dentro de su rango.' });
  }
  if (fuera(o.kcal.min, 800, 8000) || fuera(o.kcal.max, 800, 8000) || o.kcal.min >= o.kcal.max) {
    e.push({ campo: 'kcal', mensaje: 'Las calorías van de 800 a 8.000, con el mínimo menor que el máximo.' });
  }
  if (fuera(o.hidratos.min, 0, 1500) || fuera(o.hidratos.max, 0, 1500) || o.hidratos.min > o.hidratos.max) {
    e.push({ campo: 'hidratos', mensaje: 'Los hidratos van de 0 a 1.500 g, con el mínimo menor o igual al máximo.' });
  }
  if (fuera(o.grasas.min, 0, 500) || fuera(o.grasas.max, 0, 500) || o.grasas.min > o.grasas.max) {
    e.push({ campo: 'grasas', mensaje: 'Las grasas van de 0 a 500 g, con el mínimo menor o igual al máximo.' });
  }
  if (fuera(o.agua, 250, 6000)) e.push({ campo: 'agua', mensaje: 'El agua tiene que estar entre 250 y 6.000 ml.' });
  if (fuera(o.umbralComida, 1, 60)) e.push({ campo: 'umbralComida', mensaje: 'El mínimo de proteína por comida tiene que estar entre 1 y 60 g.' });
  return e;
}
