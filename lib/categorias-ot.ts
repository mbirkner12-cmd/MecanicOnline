export const CATEGORIAS_OT = [
  {
    key: 'mantencion',
    label: 'Mantención',
    bg: 'bg-blue-100', text: 'text-blue-700', dot: 'bg-blue-500',
    keywords: ['aceite', 'filtro', 'bujía', 'bujia', 'mantención', 'mantencion', 'revisión', 'revision', 'general', 'service', 'lubricante'],
  },
  {
    key: 'frenos',
    label: 'Frenos',
    bg: 'bg-red-100', text: 'text-red-700', dot: 'bg-red-500',
    keywords: ['pastilla', 'disco', 'freno', 'liquido freno', 'líquido freno', 'mordaza', 'caliper', 'zapata', 'rotor'],
  },
  {
    key: 'suspension',
    label: 'Suspensión',
    bg: 'bg-orange-100', text: 'text-orange-700', dot: 'bg-orange-500',
    keywords: ['amortiguador', 'rótula', 'rotula', 'terminal', 'suspensión', 'suspension', 'resorte', 'bieleta', 'silent block', 'brazo', 'muñon', 'barra'],
  },
  {
    key: 'motor',
    label: 'Motor',
    bg: 'bg-purple-100', text: 'text-purple-700', dot: 'bg-purple-500',
    keywords: ['distribución', 'distribucion', 'junta', 'culata', 'motor', 'correa', 'cadena', 'pistón', 'piston', 'válvula', 'valvula', 'timing'],
  },
  {
    key: 'transmision',
    label: 'Transmisión',
    bg: 'bg-amber-100', text: 'text-amber-700', dot: 'bg-amber-500',
    keywords: ['embrague', 'clutch', 'caja', 'homocinética', 'homocinetica', 'diferencial', 'transmisión', 'transmision', 'cardán', 'cardan'],
  },
  {
    key: 'electrico',
    label: 'Eléctrico',
    bg: 'bg-cyan-100', text: 'text-cyan-700', dot: 'bg-cyan-500',
    keywords: ['batería', 'bateria', 'alternador', 'arranque', 'eléctrico', 'electrico', 'fusible', 'sensor', 'scanner', 'diagnóstico', 'diagnostico', 'foco', 'ampolleta', 'módulo', 'modulo'],
  },
  {
    key: 'refrigeracion',
    label: 'Refrigeración',
    bg: 'bg-teal-100', text: 'text-teal-700', dot: 'bg-teal-500',
    keywords: ['radiador', 'termostato', 'refrigerante', 'coolant', 'aire acondicionado', 'a/c', 'ventilador', 'anticongelante'],
  },
  {
    key: 'neumaticos',
    label: 'Neumáticos',
    bg: 'bg-green-100', text: 'text-green-700', dot: 'bg-green-500',
    keywords: ['neumático', 'neumatico', 'llanta', 'balanceo', 'alineación', 'alineacion', 'goma', 'rueda'],
  },
  {
    key: 'interiores',
    label: 'Interiores',
    bg: 'bg-pink-100', text: 'text-pink-700', dot: 'bg-pink-500',
    keywords: ['tapiz', 'tapicería', 'tapiceria', 'asiento', 'volante', 'alfombra', 'techo', 'interior', 'panel', 'puerta', 'vidrio', 'espejo', 'retrovisor', 'manilla'],
  },
  {
    key: 'otro',
    label: 'Otro',
    bg: 'bg-zinc-100', text: 'text-zinc-600', dot: 'bg-zinc-400',
    keywords: [],
  },
] as const;

export type CategoriaKey = typeof CATEGORIAS_OT[number]['key'];

export function getCategoriaConfig(key: CategoriaKey) {
  return CATEGORIAS_OT.find(c => c.key === key) ?? CATEGORIAS_OT[CATEGORIAS_OT.length - 1];
}

export function matchItemToCategoria(detalle: string, disponibles: CategoriaKey[]): CategoriaKey | null {
  const lower = detalle.toLowerCase();
  for (const cat of CATEGORIAS_OT) {
    if (!disponibles.includes(cat.key)) continue;
    if (cat.key === 'otro') continue;
    if ((cat.keywords as readonly string[]).some(kw => lower.includes(kw))) return cat.key;
  }
  return null;
}
