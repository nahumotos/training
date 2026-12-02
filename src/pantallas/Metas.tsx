import { useId, useState, type FormEvent } from 'react';
import { Icono } from '../componentes/Icono';
import { leerNumero } from '../dominio/formato';
import { faltanMetas, macrosSugeridos, UMBRAL_COMIDA_INICIAL, validarObjetivos, type ErrorValidacion } from '../dominio/perfil';
import type { Objetivos, Perfil } from '../dominio/tipos';
import { useAvisos } from '../estado/Avisos';
import estilos from './Ajustes.module.css';

// Las metas diarias de cada cuenta: proteína, calorías, hidratos, grasas y agua. Las cuentas
// nuevas arrancan sin metas y las ponen acá (en Ajustes, o en Comidas antes de empezar).

type FormMetas = Record<'pObj' | 'pMin' | 'pMax' | 'kMin' | 'kMax' | 'cMin' | 'cMax' | 'gMin' | 'gMax' | 'agua' | 'umbral', string>;

const VACIO: FormMetas = {
  pObj: '',
  pMin: '',
  pMax: '',
  kMin: '',
  kMax: '',
  cMin: '',
  cMax: '',
  gMin: '',
  gMax: '',
  agua: '',
  umbral: String(UMBRAL_COMIDA_INICIAL),
};

const aForm = (o: Objetivos): FormMetas => ({
  pObj: String(o.proteina.obj),
  pMin: String(o.proteina.min),
  pMax: String(o.proteina.max),
  kMin: String(o.kcal.min),
  kMax: String(o.kcal.max),
  cMin: String(o.hidratos.min),
  cMax: String(o.hidratos.max),
  gMin: String(o.grasas.min),
  gMax: String(o.grasas.max),
  agua: String(o.agua),
  umbral: String(o.umbralComida),
});

/** Hidratos y grasas son opcionales: si quedan los dos campos vacíos, se calculan con las calorías y la proteína. */
const deForm = (f: FormMetas): Objetivos => {
  const n = (s: string) => leerNumero(s) ?? Number.NaN;
  const vacio = (a: string, b: string) => !a.trim() && !b.trim();
  const kcal = { min: n(f.kMin), max: n(f.kMax) };
  const proteina = { obj: n(f.pObj), min: n(f.pMin), max: n(f.pMax) };
  // Sin calorías o proteína válidas no se calcula nada: el error que se muestra es el de esos campos.
  const base = Number.isFinite(kcal.min) && Number.isFinite(kcal.max) && Number.isFinite(proteina.obj);
  const sugeridos = base ? macrosSugeridos(kcal, proteina.obj) : { hidratos: { min: 0, max: 0 }, grasas: { min: 0, max: 0 } };
  return {
    proteina,
    kcal,
    hidratos: vacio(f.cMin, f.cMax) ? sugeridos.hidratos : { min: n(f.cMin), max: n(f.cMax) },
    grasas: vacio(f.gMin, f.gMax) ? sugeridos.grasas : { min: n(f.gMin), max: n(f.gMax) },
    agua: n(f.agua),
    umbralComida: n(f.umbral),
  };
};

const CAMPOS: { titulo: string; campos: [keyof FormMetas, string][]; error: string[] }[] = [
  {
    titulo: 'Proteína (g por día)',
    campos: [
      ['pObj', 'Objetivo'],
      ['pMin', 'Mínimo'],
      ['pMax', 'Máximo'],
    ],
    error: ['proteina.obj', 'proteina.rango'],
  },
  {
    titulo: 'Calorías (kcal por día)',
    campos: [
      ['kMin', 'Mínimo'],
      ['kMax', 'Máximo'],
    ],
    error: ['kcal'],
  },
  {
    titulo: 'Hidratos (g por día, opcional)',
    campos: [
      ['cMin', 'Mínimo'],
      ['cMax', 'Máximo'],
    ],
    error: ['hidratos'],
  },
  {
    titulo: 'Grasas (g por día, opcional)',
    campos: [
      ['gMin', 'Mínimo'],
      ['gMax', 'Máximo'],
    ],
    error: ['grasas'],
  },
  {
    titulo: 'Otros',
    campos: [
      ['agua', 'Agua (ml)'],
      ['umbral', 'Proteína por comida (g)'],
    ],
    error: ['agua', 'umbralComida'],
  },
];

export function MetasForm({ perfil, alGuardar, titulo = 'Tus metas diarias' }: { perfil: Perfil; alGuardar: (p: Perfil) => void; titulo?: string }) {
  const id = useId();
  const { avisar } = useAvisos();
  const nuevas = faltanMetas(perfil);
  const [f, setF] = useState(() => (nuevas ? VACIO : aForm(perfil.objetivos)));
  const [errores, setErrores] = useState<ErrorValidacion[]>([]);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const o = deForm(f);
    const err = validarObjetivos(o);
    setErrores(err);
    if (err.length) return;
    alGuardar({ ...perfil, objetivos: o, objetivosPropios: true });
    avisar('Metas guardadas');
  };

  return (
    <form id="metas" className="tarjeta" onSubmit={enviar} aria-labelledby={`${id}-t`} noValidate>
      <h2 id={`${id}-t`} className="titulo-seccion con-icono">
        <Icono nombre="disco" tam={20} />
        {titulo}
      </h2>
      <p className="tenue">
        {nuevas
          ? 'Todavía no pusiste tus metas. Con ellas, Comidas te muestra cuánto te falta cada día.'
          : 'Son las que usa Comidas para cada día. Cambialas cuando quieras.'}
      </p>
      <ul className="lista-reglas ayuda">
        <li>Proteína: una referencia habitual para quien entrena es de 1,6 a 2,2 g por kilo de peso por día.</li>
        <li>Calorías: si no sabés las tuyas, partí de una estimación y ajustala después de 2 semanas, según cómo cambien tu peso y tu cintura.</li>
        <li>Hidratos y grasas: si los dejás vacíos, se calculan con tus calorías y tu proteína.</li>
      </ul>
      {CAMPOS.map((g) => {
        const errs = errores.filter((x) => g.error.includes(x.campo));
        return (
          <fieldset key={g.titulo} className={estilos.grupo}>
            <legend className={estilos.leyenda}>{g.titulo}</legend>
            <div className="grilla-campos">
              {g.campos.map(([k, texto]) => (
                <div className="campo" key={k}>
                  <label htmlFor={`${id}-${k}`}>{texto}</label>
                  <input
                    id={`${id}-${k}`}
                    className="entrada"
                    inputMode="numeric"
                    autoComplete="off"
                    value={f[k]}
                    onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))}
                    aria-invalid={errs.length > 0}
                  />
                </div>
              ))}
            </div>
            {errs.map((x) => (
              <p key={x.campo} className="error" role="alert">
                {x.mensaje}
              </p>
            ))}
          </fieldset>
        );
      })}
      <div className={estilos.acciones}>
        <button type="submit" className="boton primario">
          Guardar metas
        </button>
      </div>
    </form>
  );
}
