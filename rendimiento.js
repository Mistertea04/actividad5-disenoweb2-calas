import { availableParallelism, freemem, totalmem } from 'node:os';

const GiB = 1024 ** 3;
const niveles = [
  { num_ctx: 1024, num_batch: 64, reserva: 0.75 },
  { num_ctx: 2048, num_batch: 128, reserva: 1.25 },
  { num_ctx: 4096, num_batch: 256, reserva: 2.5 },
  { num_ctx: 8192, num_batch: 512, reserva: 4 },
];

export function opciones(nivel, cpu = availableParallelism()) {
  const indice = Number.isInteger(nivel) && niveles[nivel] ? nivel : 0;
  const { num_ctx, num_batch } = niveles[indice];
  return {
    num_ctx,
    num_batch,
    num_thread: Math.max(1, Math.round((Math.min(cpu, 16) * (indice + 1)) / 4)),
  };
}

// Estimación conservadora para CPU. El tamaño en disco solo aproxima los pesos en RAM.
export function evaluar(
  modelos,
  equipo = {
    total: totalmem() / GiB,
    libre: freemem() / GiB,
    cpu: availableParallelism(),
  }
) {
  const { total, libre, cpu } = equipo;
  const perfiles = niveles.map((_, i) => opciones(i, cpu));
  const candidatos = modelos.filter(
    (m) => !m.capabilities?.length || m.capabilities.includes('completion')
  );
  const resultados = candidatos.map((m) => {
    const peso = m.size / GiB;
    const riesgos = niveles.map(({ reserva, num_ctx }, i) => {
      if (!(peso > 0)) return 'desconocido';
      const carga = peso + reserva;
      if (carga > libre || carga > total * 0.85) return 'alto';
      if (carga > libre * 0.75 || cpu < (i + 1) * 2 || m.details?.context_length < num_ctx)
        return 'medio';
      return 'bajo';
    });
    return { nombre: m.name, riesgos, nivel: Math.max(0, riesgos.lastIndexOf('bajo')), peso };
  });
  // Prefiere el mayor modelo con margen. Si ninguno cabe, elige el menor.
  const seguros = resultados.filter((m) => m.riesgos[0] === 'bajo');
  const orden = seguros.length ? seguros : resultados.filter((m) => m.peso > 0);
  orden.sort((a, b) => (seguros.length ? b.peso - a.peso : a.peso - b.peso));
  return { equipo, perfiles, resultados, sugerido: orden[0]?.nombre };
}
