'use client';

import { useEffect, useState } from 'react';
import { Car, ChevronDown, ChevronRight, ChevronLeft, Wrench, LogOut, Calendar, Search, Gauge, FileText, CheckCircle, Clock, ExternalLink, AlertCircle, CalendarPlus, Send, X } from 'lucide-react';

interface OTCliente {
  id: number;
  numero: string;
  estado: string;
  fecha_hora_inicio: string | null;
  fecha_hora_fin: string | null;
  diagnostico: string | null;
  categorias: string | null;
  vehiculo_id: number;
  mecanico_nombre: string | null;
  cot_total: number | null;
  cot_mo_detalle: string | null;
  cot_repuestos: string | null;
  recepcion_motivo: string | null;
  km_proxima_mantencion: number | null;
  proxima_mantencion_nota: string | null;
  pagado: boolean;
  tipo_documento: string;
  boleta_url: string | null;
  plazo_pago: string | null;
}

interface CotizacionPendiente {
  id: number;
  numero: string;
  total: number;
  estado: string;
  vehiculo_id: number;
  created_at: string;
  mano_de_obra_detalle: string | null;
  repuestos: string;
}

interface VehiculoCliente {
  id: number;
  patente: string;
  marca: string;
  modelo: string;
  anio: number;
  kilometraje_actual: number | null;
  ots: OTCliente[];
  cotizaciones_pendientes: CotizacionPendiente[];
}

interface CobroCliente {
  id: number;
  numero: string;
  estado: string;
  pagado: boolean;
  tipo_documento: string;
  boleta_url: string | null;
  plazo_pago: string | null;
  fecha_hora_fin: string | null;
  fecha_hora_inicio: string | null;
  updated_at: string;
  vehiculo: { id: number; patente: string; marca: string; modelo: string } | null;
  cot_total: number | null;
}

interface SolicitudTurno {
  id: number;
  fecha_solicitada: string;
  hora_preferida: string | null;
  motivo: string;
  estado: 'pendiente' | 'aceptada' | 'rechazada';
  nota_taller: string | null;
  created_at: string;
  vehiculo: { id: number; patente: string; marca: string; modelo: string } | null;
}

const ESTADO_LABELS: Record<string, { label: string; cls: string }> = {
  creada:               { label: 'Programada',         cls: 'bg-zinc-100 text-zinc-600' },
  en_reparacion:        { label: 'En reparación',      cls: 'bg-blue-100 text-blue-700' },
  listo_para_entregar:  { label: 'Listo para retirar', cls: 'bg-green-100 text-green-700' },
  entregado:            { label: 'Entregado',           cls: 'bg-zinc-100 text-zinc-500' },
};


function formatFecha(s: string | null) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatCLP(n: number) {
  return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(Math.round(n));
}

export default function ClientePortalPage() {
  const [vehiculos, setVehiculos] = useState<VehiculoCliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [pagina, setPagina] = useState<'vehiculos' | 'pagos' | 'turnos'>('vehiculos');
  const [nombre, setNombre] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [cobros, setCobros] = useState<CobroCliente[]>([]);
  const [boletaViewer, setBoletaViewer] = useState<{ url: string; tipo: string; numero: string } | null>(null);
  const [cargandoBoleta, setCargandoBoleta] = useState<number | null>(null);

  // Turnos state
  const [solicitudes, setSolicitudes] = useState<SolicitudTurno[]>([]);
  const [turnoFecha, setTurnoFecha] = useState('');
  const [turnoHora, setTurnoHora] = useState('');
  const [turnoMotivo, setTurnoMotivo] = useState('');
  const [turnoVehiculo, setTurnoVehiculo] = useState(''); // '' = sin especificar, 'nuevo' = nuevo, number string = id existente
  const [turnoNuevaPatente, setTurnoNuevaPatente] = useState('');
  const [turnoNuevaMarca, setTurnoNuevaMarca] = useState('');
  const [turnoNuevoModelo, setTurnoNuevoModelo] = useState('');
  const [turnoNuevoAnio, setTurnoNuevoAnio] = useState('');
  const [enviandoTurno, setEnviandoTurno] = useState(false);
  const [turnoEnviado, setTurnoEnviado] = useState(false);
  const [calMes, setCalMes] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.json() as Promise<{ nombre?: string }>)
      .then(d => { if (d.nombre) setNombre(d.nombre); })
      .catch(() => {});

    fetch('/api/cliente/historial')
      .then(r => r.json() as Promise<{ vehiculos: VehiculoCliente[] }>)
      .then(d => setVehiculos(d.vehiculos ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));

    fetch('/api/cliente/solicitudes')
      .then(r => r.json() as Promise<SolicitudTurno[]>)
      .then(d => setSolicitudes(Array.isArray(d) ? d : []))
      .catch(() => {});

    fetch('/api/cliente/cobros')
      .then(r => r.json() as Promise<CobroCliente[]>)
      .then(d => setCobros(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, []);

  const handleEnviarTurno = async () => {
    if (!turnoFecha || !turnoMotivo.trim()) return;
    if (turnoVehiculo === 'nuevo' && (!turnoNuevaPatente.trim() || !turnoNuevaMarca.trim() || !turnoNuevoModelo.trim())) return;
    setEnviandoTurno(true);
    try {
      const body: Record<string, unknown> = {
        fecha_solicitada: turnoFecha,
        hora_preferida: turnoHora || undefined,
        motivo: turnoMotivo.trim(),
      };
      if (turnoVehiculo === 'nuevo') {
        // Si la patente ya existe en sus vehículos, usar ese id directamente
        const existing = vehiculos.find(v => v.patente.toUpperCase() === turnoNuevaPatente.trim().toUpperCase());
        if (existing) {
          body.vehiculo_id = existing.id;
        } else {
          body.nuevo_vehiculo = {
            patente: turnoNuevaPatente.trim().toUpperCase(),
            marca: turnoNuevaMarca.trim(),
            modelo: turnoNuevoModelo.trim(),
            anio: turnoNuevoAnio ? Number(turnoNuevoAnio) : undefined,
          };
        }
      } else if (turnoVehiculo) {
        body.vehiculo_id = Number(turnoVehiculo);
      }

      const res = await fetch('/api/cliente/solicitudes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const nueva = await res.json() as SolicitudTurno;
        // Si se creó un vehículo nuevo, actualizar la lista local
        if (nueva.vehiculo && turnoVehiculo === 'nuevo') {
          setVehiculos(prev => [...prev, { ...nueva.vehiculo!, anio: new Date().getFullYear(), kilometraje_actual: null, ots: [], cotizaciones_pendientes: [] }]);
        }
        setSolicitudes(prev => [nueva, ...prev]);
        setTurnoFecha('');
        setTurnoHora('');
        setTurnoMotivo('');
        setTurnoVehiculo('');
        setTurnoNuevaPatente('');
        setTurnoNuevaMarca('');
        setTurnoNuevoModelo('');
        setTurnoNuevoAnio('');
        setTurnoEnviado(true);
        setTimeout(() => setTurnoEnviado(false), 4000);
      }
    } finally {
      setEnviandoTurno(false);
    }
  };

  const handleAbrirBoleta = async (otId: number, tipo: string, numero: string) => {
    setCargandoBoleta(otId);
    try {
      const res = await fetch(`/api/ordenes-trabajo/${otId}/boleta`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setBoletaViewer({ url, tipo, numero });
    } finally {
      setCargandoBoleta(null);
    }
  };

  const handleCerrarVisor = () => {
    if (boletaViewer) URL.revokeObjectURL(boletaViewer.url);
    setBoletaViewer(null);
  };

  const toggle = (id: number) =>
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const vehiculosFiltrados = vehiculos.filter(v =>
    busqueda.trim() === '' ||
    v.patente.toLowerCase().includes(busqueda.trim().toLowerCase()) ||
    `${v.marca} ${v.modelo}`.toLowerCase().includes(busqueda.trim().toLowerCase())
  );

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const todasLasCots = vehiculos.flatMap(v => v.cotizaciones_pendientes.map(c => ({ ...c, vehiculo: v })));
  const cobrosPendientes = cobros.filter(c => !c.pagado);
  const cobrosPagados = cobros.filter(c => c.pagado);
  const totalPagadoGlobal = cobrosPagados.reduce((s, c) => s + (c.cot_total ?? 0), 0);
  const totalPendienteGlobal = cobrosPendientes.reduce((s, c) => s + (c.cot_total ?? 0), 0);
  const hoy = new Date();

  const totalPendientePagos = cobrosPendientes.length;
  const totalCotsPendientes = todasLasCots.length;
  const turnosPendientes = solicitudes.filter(s => s.estado === 'pendiente').length;

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-zinc-700" />
            <span className="font-bold text-zinc-900 tracking-tight">MecanicOnline</span>
          </div>
          <div className="flex items-center gap-3">
            {nombre && <span className="text-sm text-zinc-600 hidden sm:block">{nombre}</span>}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800 transition-colors"
            >
              <LogOut className="size-3.5" />
              Salir
            </button>
          </div>
        </div>
        {/* Navegación de página */}
        <div className="max-w-4xl mx-auto px-4 flex gap-1 border-t border-zinc-100">
          <button
            onClick={() => setPagina('vehiculos')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              pagina === 'vehiculos'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent text-zinc-400 hover:text-zinc-600'
            }`}
          >
            <Car className="size-3.5" /> Mis vehículos
          </button>
          <button
            onClick={() => setPagina('turnos')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              pagina === 'turnos'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent text-zinc-400 hover:text-zinc-600'
            }`}
          >
            <CalendarPlus className="size-3.5" />
            Turnos
            {turnosPendientes > 0 && (
              <span className="ml-1 bg-blue-500 text-white text-[10px] font-bold rounded-full px-1.5 py-px leading-none">
                {turnosPendientes}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-6">

        {/* ── Página: Mis vehículos ── */}
        {pagina === 'vehiculos' && (
          <>
            <div>
              <h1 className="text-2xl font-bold text-zinc-900">Mis vehículos</h1>
              <p className="text-zinc-500 text-sm mt-0.5">
                {nombre ? `Bienvenido, ${nombre}` : 'Bienvenido'} — historial de servicios de sus vehículos.
              </p>
            </div>

            {!loading && vehiculos.length > 0 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar por patente o vehículo..."
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-200 transition-colors"
                />
              </div>
            )}

            {loading ? (
              <div className="flex flex-col gap-4">
                {[1, 2].map(i => (
                  <div key={i} className="bg-white rounded-xl border border-zinc-200 p-5 animate-pulse">
                    <div className="h-5 bg-zinc-100 rounded w-32 mb-2" />
                    <div className="h-4 bg-zinc-100 rounded w-48" />
                  </div>
                ))}
              </div>
            ) : vehiculos.length === 0 ? (
              <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-zinc-400">
                No hay vehículos registrados para su cuenta.
              </div>
            ) : vehiculosFiltrados.length === 0 ? (
              <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-zinc-400">
                No se encontraron vehículos con &ldquo;{busqueda}&rdquo;.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {vehiculosFiltrados.map(v => {
                  const isOpen = expanded.has(v.id);
                  const otsPendientes = v.ots.filter(o => o.estado !== 'entregado').length;
                  const latestMantencion = v.ots.find(o => o.km_proxima_mantencion != null || o.proxima_mantencion_nota);

                  return (
                    <div key={v.id} className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                      <button
                        onClick={() => toggle(v.id)}
                        className="w-full flex items-center justify-between px-5 py-4 hover:bg-zinc-50 transition-colors text-left"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-zinc-100 flex items-center justify-center shrink-0">
                            <Car className="size-5 text-zinc-500" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-zinc-900 font-mono tracking-wide">{v.patente}</span>
                              <span className="text-zinc-500 text-sm">{v.marca} {v.modelo}</span>
                              <span className="text-zinc-400 text-xs">{v.anio}</span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className="text-xs text-zinc-400">{v.ots.length} {v.ots.length === 1 ? 'servicio' : 'servicios'}</span>
                              {otsPendientes > 0 && (
                                <span className="text-xs font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full">
                                  {otsPendientes} en curso
                                </span>
                              )}
                              {v.kilometraje_actual && (
                                <span className="text-xs text-zinc-400">{v.kilometraje_actual.toLocaleString('es-CL')} km</span>
                              )}
                            </div>
                            {latestMantencion && (
                              <div className="flex items-center gap-1 mt-1">
                                <Gauge className="size-3 text-amber-500 shrink-0" />
                                <span className="text-xs text-amber-700">
                                  {latestMantencion.km_proxima_mantencion != null && (
                                    <>Próx. mant. <span className="font-semibold">{latestMantencion.km_proxima_mantencion.toLocaleString('es-CL')} km</span></>
                                  )}
                                  {latestMantencion.km_proxima_mantencion != null && latestMantencion.proxima_mantencion_nota && ' · '}
                                  {latestMantencion.proxima_mantencion_nota}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                        {isOpen
                          ? <ChevronDown className="size-4 text-zinc-400 shrink-0" />
                          : <ChevronRight className="size-4 text-zinc-400 shrink-0" />
                        }
                      </button>

                      {isOpen && (
                        <div className="border-t border-zinc-100">
                          {v.ots.length === 0 ? (
                            <p className="px-5 py-4 text-sm text-zinc-400 italic">Sin servicios registrados.</p>
                          ) : (
                            <div className="divide-y divide-zinc-50">
                              {v.ots.map(ot => {
                                const estado = ESTADO_LABELS[ot.estado] ?? { label: ot.estado, cls: 'bg-zinc-100 text-zinc-500' };
                                const moItems: { detalle: string; monto: number }[] = (() => { try { return JSON.parse(ot.cot_mo_detalle ?? '[]'); } catch { return []; } })();
                                const repItems: { detalle: string; cantidad: number; valor_unitario: number }[] = (() => { try { return JSON.parse(ot.cot_repuestos ?? '[]'); } catch { return []; } })();
                                const fecha = ot.fecha_hora_fin ?? ot.fecha_hora_inicio;

                                return (
                                  <div key={ot.id} className="px-5 py-4">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex flex-col gap-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="font-mono text-xs font-semibold text-zinc-500">{ot.numero}</span>
                                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${estado.cls}`}>
                                            {estado.label}
                                          </span>
                                        </div>
                                        {(ot.recepcion_motivo || ot.diagnostico) && (
                                          <p className="text-sm text-zinc-700 mt-1">{ot.recepcion_motivo || ot.diagnostico}</p>
                                        )}
                                        {(ot.km_proxima_mantencion != null || ot.proxima_mantencion_nota) && (
                                          <div className="flex items-start gap-1.5 mt-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                                            <Gauge className="size-3.5 text-amber-600 shrink-0 mt-0.5" />
                                            <div>
                                              {ot.km_proxima_mantencion != null && (
                                                <p className="text-xs text-amber-800">
                                                  Próxima mantención a los <span className="font-semibold">{ot.km_proxima_mantencion.toLocaleString('es-CL')} km</span>
                                                </p>
                                              )}
                                              {ot.proxima_mantencion_nota && <p className="text-xs text-amber-700 mt-0.5">{ot.proxima_mantencion_nota}</p>}
                                            </div>
                                          </div>
                                        )}
                                        {moItems.length > 0 && (
                                          <div className="mt-2">
                                            <p className="text-xs font-semibold text-zinc-500 mb-1 flex items-center gap-1"><Wrench className="size-3" /> Trabajos</p>
                                            <ul className="flex flex-col gap-0.5">
                                              {moItems.map((m, i) => (
                                                <li key={i} className="text-sm text-zinc-600 flex items-baseline gap-1.5"><span className="text-zinc-300">·</span>{m.detalle}</li>
                                              ))}
                                            </ul>
                                          </div>
                                        )}
                                        {repItems.length > 0 && (
                                          <div className="mt-2">
                                            <p className="text-xs font-semibold text-zinc-500 mb-1">Repuestos / materiales</p>
                                            <ul className="flex flex-col gap-0.5">
                                              {repItems.map((r, i) => (
                                                <li key={i} className="text-sm text-zinc-600 flex items-baseline gap-1.5"><span className="text-zinc-300">·</span>{r.detalle} ×{r.cantidad}</li>
                                              ))}
                                            </ul>
                                          </div>
                                        )}
                                        {ot.mecanico_nombre && <p className="text-xs text-zinc-400 mt-1">Mecánico: {ot.mecanico_nombre}</p>}
                                      </div>
                                      <div className="flex flex-col items-end gap-1.5 shrink-0 text-right">
                                        {fecha && (
                                          <span className="flex items-center gap-1 text-xs text-zinc-400">
                                            <Calendar className="size-3" />{formatFecha(fecha)}
                                          </span>
                                        )}
                                        {ot.cot_total != null && ot.cot_total > 0 && (
                                          <span className="text-sm font-semibold text-zinc-800">{formatCLP(ot.cot_total)}</span>
                                        )}
                                        <a
                                          href={`/api/ordenes-trabajo/${ot.id}/pdf`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-700 transition-colors"
                                        >
                                          <FileText className="size-3" /> Ver OT <ExternalLink className="size-2.5" />
                                        </a>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ── Página: Estado de pagos ── */}
        {pagina === 'pagos' && (
          <>
            <div>
              <h1 className="text-2xl font-bold text-zinc-900">Estado de pagos</h1>
              <p className="text-zinc-500 text-sm mt-0.5">Resumen de facturas, boletas y cotizaciones pendientes.</p>
            </div>

            {loading ? (
              <div className="flex flex-col gap-4">
                {[1, 2].map(i => (
                  <div key={i} className="bg-white rounded-xl border border-zinc-200 p-5 animate-pulse">
                    <div className="h-5 bg-zinc-100 rounded w-32 mb-2" />
                    <div className="h-4 bg-zinc-100 rounded w-48" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {/* Resumen global */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-green-50 rounded-xl px-5 py-4">
                    <p className="text-xs text-green-700 font-medium mb-1">Total pagado</p>
                    <p className="text-2xl font-bold text-green-800">{formatCLP(totalPagadoGlobal)}</p>
                  </div>
                  <div className={`rounded-xl px-5 py-4 ${totalPendienteGlobal > 0 ? 'bg-amber-50' : 'bg-zinc-50'}`}>
                    <p className={`text-xs font-medium mb-1 ${totalPendienteGlobal > 0 ? 'text-amber-700' : 'text-zinc-500'}`}>Pendiente de pago</p>
                    <p className={`text-2xl font-bold ${totalPendienteGlobal > 0 ? 'text-amber-800' : 'text-zinc-400'}`}>{formatCLP(totalPendienteGlobal)}</p>
                  </div>
                </div>

                {/* Cotizaciones pendientes de aprobación */}
                {todasLasCots.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-zinc-700 mb-3 flex items-center gap-1.5">
                      <AlertCircle className="size-4 text-orange-500" /> Cotizaciones pendientes de aprobación
                    </p>
                    <div className="flex flex-col gap-2">
                      {todasLasCots.map(cot => {
                        const moItems: { detalle: string; monto: number }[] = (() => { try { return JSON.parse(cot.mano_de_obra_detalle ?? '[]'); } catch { return []; } })();
                        return (
                          <div key={cot.id} className="bg-white rounded-xl border border-orange-200 px-5 py-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex flex-col gap-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-xs font-semibold text-zinc-500">{cot.numero}</span>
                                  <span className="text-xs font-medium text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">Pendiente de aprobación</span>
                                  <span className="text-xs text-zinc-400 font-mono">{cot.vehiculo.patente}</span>
                                </div>
                                {moItems.length > 0 && (
                                  <ul className="flex flex-col gap-0.5 mt-1">
                                    {moItems.map((m, i) => (
                                      <li key={i} className="text-sm text-zinc-600 flex items-baseline gap-1.5"><span className="text-zinc-300">·</span>{m.detalle}</li>
                                    ))}
                                  </ul>
                                )}
                                <span className="text-xs text-zinc-400 mt-0.5">{formatFecha(cot.created_at)}</span>
                              </div>
                              <div className="flex flex-col items-end gap-1.5 shrink-0">
                                <span className="text-base font-bold text-zinc-800">{formatCLP(cot.total)}</span>
                                <a
                                  href={`/api/cotizaciones/${cot.id}/pdf`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-700 transition-colors"
                                >
                                  <FileText className="size-3" /> Ver cotización <ExternalLink className="size-2.5" />
                                </a>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* OTs pendientes de pago */}
                {cobrosPendientes.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-zinc-700 mb-3 flex items-center gap-1.5">
                      <Clock className="size-4 text-amber-500" /> Facturas / boletas pendientes de pago
                    </p>
                    <div className="flex flex-col gap-2">
                      {cobrosPendientes.map(ot => {
                        const plazoDate = ot.plazo_pago ? new Date(ot.plazo_pago) : null;
                        const vencido = plazoDate && plazoDate < hoy;
                        return (
                          <div key={ot.id} className={`bg-white rounded-xl border px-5 py-4 ${vencido ? 'border-red-200' : 'border-amber-200'}`}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-xs font-semibold text-zinc-500">{ot.numero}</span>
                                  {vencido ? (
                                    <span className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 px-2 py-0.5 rounded-full">
                                      <AlertCircle className="size-3" /> Vencido
                                    </span>
                                  ) : (
                                    <span className="flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                                      <Clock className="size-3" /> Pendiente
                                    </span>
                                  )}
                                  {ot.vehiculo && <span className="text-xs text-zinc-400 font-mono">{ot.vehiculo.patente}</span>}
                                </div>
                                {ot.plazo_pago && (
                                  <p className={`text-xs mt-0.5 ${vencido ? 'text-red-600 font-medium' : 'text-zinc-500'}`}>
                                    Vence el {new Date(ot.plazo_pago + 'T00:00:00').toLocaleDateString('es-CL', { day: '2-digit', month: 'long', year: 'numeric' })}
                                  </p>
                                )}
                                <span className="text-xs text-zinc-400">{ot.tipo_documento === 'factura' ? 'Factura' : 'Boleta'} · {formatFecha(ot.fecha_hora_fin ?? ot.fecha_hora_inicio)}</span>
                              </div>
                              <div className="flex flex-col items-end gap-1.5 shrink-0">
                                {ot.cot_total != null && ot.cot_total > 0 && (
                                  <span className="text-base font-bold text-zinc-800">{formatCLP(ot.cot_total)}</span>
                                )}
                                {ot.boleta_url && (
                                  <button
                                    onClick={() => handleAbrirBoleta(ot.id, ot.tipo_documento, ot.numero)}
                                    disabled={cargandoBoleta === ot.id}
                                    className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-700 transition-colors disabled:opacity-50">
                                    <FileText className="size-3" />
                                    {cargandoBoleta === ot.id ? 'Cargando...' : (ot.tipo_documento === 'factura' ? 'Ver factura' : 'Ver boleta')}
                                    {cargandoBoleta !== ot.id && <ExternalLink className="size-2.5" />}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* OTs pagadas */}
                {cobrosPagados.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-zinc-700 mb-3 flex items-center gap-1.5">
                      <CheckCircle className="size-4 text-green-500" /> Pagados
                    </p>
                    <div className="flex flex-col gap-2">
                      {cobrosPagados.map(ot => (
                        <div key={ot.id} className="bg-white rounded-xl border border-zinc-200 px-5 py-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-xs font-semibold text-zinc-500">{ot.numero}</span>
                                <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                                  <CheckCircle className="size-3" /> Pagado
                                </span>
                                {ot.vehiculo && <span className="text-xs text-zinc-400 font-mono">{ot.vehiculo.patente}</span>}
                              </div>
                              <span className="text-xs text-zinc-400">{ot.tipo_documento === 'factura' ? 'Factura' : 'Boleta'} · {formatFecha(ot.fecha_hora_fin ?? ot.fecha_hora_inicio)}</span>
                            </div>
                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              {ot.cot_total != null && ot.cot_total > 0 && (
                                <span className="text-base font-bold text-zinc-800">{formatCLP(ot.cot_total)}</span>
                              )}
                              {ot.boleta_url && (
                                <a href={ot.boleta_url} target="_blank" rel="noopener noreferrer"
                                  className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-700 transition-colors">
                                  <FileText className="size-3" />
                                  {ot.tipo_documento === 'factura' ? 'Ver factura' : 'Ver boleta'}
                                  <ExternalLink className="size-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {cobros.length === 0 && todasLasCots.length === 0 && (
                  <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-zinc-400">
                    Sin movimientos de pago registrados.
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ── Página: Turnos ── */}
        {pagina === 'turnos' && (
          <>
            <div>
              <h1 className="text-2xl font-bold text-zinc-900">Solicitar turno</h1>
              <p className="text-zinc-500 text-sm mt-0.5">Solicite una fecha para traer su vehículo al taller. Le confirmaremos la disponibilidad.</p>
            </div>

            {/* Éxito */}
            {turnoEnviado && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-700">
                <CheckCircle className="size-4 shrink-0" />
                Solicitud enviada. Le avisaremos cuando el taller la confirme.
              </div>
            )}

            {/* Calendario */}
            {(() => {
              const hoyStr = new Date().toISOString().split('T')[0];
              const y = calMes.getFullYear();
              const m = calMes.getMonth();
              const daysInMonth = new Date(y, m + 1, 0).getDate();
              const firstDow = new Date(y, m, 1).getDay();
              const prevDisabled = y === new Date().getFullYear() && m <= new Date().getMonth();
              const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
              const DIAS_SEM = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
              return (
                <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                  {/* Navegación de mes */}
                  <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100">
                    <button
                      onClick={() => setCalMes(new Date(y, m - 1, 1))}
                      disabled={prevDisabled}
                      className="p-1.5 rounded-lg hover:bg-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft className="size-4 text-zinc-600" />
                    </button>
                    <span className="text-sm font-semibold text-zinc-800">{MESES[m]} {y}</span>
                    <button
                      onClick={() => setCalMes(new Date(y, m + 1, 1))}
                      className="p-1.5 rounded-lg hover:bg-zinc-100 transition-colors"
                    >
                      <ChevronRight className="size-4 text-zinc-600" />
                    </button>
                  </div>
                  {/* Nombres de días */}
                  <div className="grid grid-cols-7 px-4 pt-3 pb-1">
                    {DIAS_SEM.map(d => (
                      <div key={d} className="text-center text-xs font-medium text-zinc-400 py-1">{d}</div>
                    ))}
                  </div>
                  {/* Días */}
                  <div className="grid grid-cols-7 px-4 pb-5 gap-y-1">
                    {Array.from({ length: firstDow }).map((_, i) => <div key={`e${i}`} />)}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const day = i + 1;
                      const dateStr = `${y}-${String(m + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
                      const isPast = dateStr < hoyStr;
                      const isToday = dateStr === hoyStr;
                      const isSelected = dateStr === turnoFecha;
                      return (
                        <button
                          key={day}
                          onClick={() => { if (!isPast) setTurnoFecha(dateStr); }}
                          disabled={isPast}
                          className={[
                            'aspect-square flex items-center justify-center rounded-lg text-sm font-medium transition-colors mx-auto w-9 h-9',
                            isPast ? 'text-zinc-300 cursor-not-allowed' : 'hover:bg-zinc-100 cursor-pointer text-zinc-800',
                            isToday && !isSelected ? 'ring-2 ring-zinc-900 ring-inset' : '',
                            isSelected ? 'bg-zinc-900 text-white hover:bg-zinc-800' : '',
                          ].join(' ')}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Historial de solicitudes */}
            {solicitudes.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-zinc-700 mb-3">Mis solicitudes</p>
                <div className="flex flex-col gap-3">
                  {solicitudes.map(s => {
                    const estadoMap = {
                      pendiente: { label: 'Pendiente de confirmación', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
                      aceptada:  { label: 'Confirmada',                cls: 'bg-green-50 text-green-700 border-green-200' },
                      rechazada: { label: 'No disponible',             cls: 'bg-red-50 text-red-700 border-red-200' },
                    };
                    const est = estadoMap[s.estado];
                    return (
                      <div key={s.id} className={`bg-white rounded-xl border px-5 py-4 ${
                        s.estado === 'aceptada' ? 'border-green-200' :
                        s.estado === 'rechazada' ? 'border-red-200' :
                        'border-zinc-200'
                      }`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${est.cls}`}>
                                {s.estado === 'aceptada' && <CheckCircle className="size-3 inline mr-0.5" />}
                                {s.estado === 'rechazada' && <X className="size-3 inline mr-0.5" />}
                                {s.estado === 'pendiente' && <Clock className="size-3 inline mr-0.5" />}
                                {est.label}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-zinc-800 mt-1">{s.motivo}</p>
                            {s.vehiculo && (
                              <p className="text-xs text-zinc-500 font-mono">{s.vehiculo.patente} · {s.vehiculo.marca} {s.vehiculo.modelo}</p>
                            )}
                            {s.nota_taller && (
                              <div className={`mt-2 text-xs rounded-lg px-3 py-2 border ${
                                s.estado === 'aceptada' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'
                              }`}>
                                <span className="font-semibold">Respuesta del taller: </span>{s.nota_taller}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                            <span className="flex items-center gap-1 text-xs font-semibold text-zinc-700">
                              <Calendar className="size-3" />
                              {new Date(s.fecha_solicitada + 'T00:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' })}
                            </span>
                            {s.hora_preferida && (
                              <span className="text-xs text-zinc-400">{s.hora_preferida}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Modal de solicitud de turno */}
      {turnoFecha && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/50 p-4"
          onClick={e => { if (e.target === e.currentTarget) setTurnoFecha(''); }}
        >
          <div className="bg-white rounded-2xl w-full max-w-lg flex flex-col gap-4 p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-zinc-800">
                {new Date(turnoFecha + 'T00:00:00').toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              <button onClick={() => setTurnoFecha('')} className="text-zinc-400 hover:text-zinc-700 transition-colors">
                <X className="size-4" />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Hora preferida <span className="text-zinc-400">(opcional)</span></label>
              <input
                type="time"
                value={turnoHora}
                onChange={e => setTurnoHora(e.target.value)}
                className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Vehículo <span className="text-zinc-400">(opcional)</span></label>
              <select
                value={turnoVehiculo}
                onChange={e => {
                  setTurnoVehiculo(e.target.value);
                  if (e.target.value !== 'nuevo') {
                    setTurnoNuevaPatente(''); setTurnoNuevaMarca('');
                    setTurnoNuevoModelo(''); setTurnoNuevoAnio('');
                  }
                }}
                className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-colors bg-white"
              >
                <option value="">Sin especificar</option>
                <option value="nuevo">+ Agregar vehículo nuevo</option>
                {vehiculos.map(v => (
                  <option key={v.id} value={v.id}>{v.patente} · {v.marca} {v.modelo} {v.anio}</option>
                ))}
              </select>
            </div>

            {turnoVehiculo === 'nuevo' && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 flex flex-col gap-3">
                <p className="text-xs font-semibold text-zinc-600">Datos del vehículo</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-zinc-600">Patente *</label>
                    <input
                      type="text"
                      value={turnoNuevaPatente}
                      onChange={e => {
                        const val = e.target.value.toUpperCase().replace(/\s/g, '');
                        setTurnoNuevaPatente(val);
                        const match = vehiculos.find(v => v.patente.toUpperCase() === val);
                        if (match) {
                          setTurnoNuevaMarca(match.marca);
                          setTurnoNuevoModelo(match.modelo);
                          setTurnoNuevoAnio(String(match.anio));
                        }
                      }}
                      placeholder="Ej: ABCD12"
                      maxLength={8}
                      className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 bg-white font-mono uppercase"
                    />
                    {turnoNuevaPatente.length >= 5 && vehiculos.find(v => v.patente.toUpperCase() === turnoNuevaPatente) && (
                      <p className="text-xs text-blue-600 flex items-center gap-1 mt-0.5">
                        <CheckCircle className="size-3" /> Vehículo encontrado — datos rellenados
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-zinc-600">Año <span className="text-zinc-400">(opcional)</span></label>
                    <input
                      type="number"
                      value={turnoNuevoAnio}
                      onChange={e => setTurnoNuevoAnio(e.target.value)}
                      placeholder="Ej: 2019"
                      min={1960}
                      max={new Date().getFullYear() + 1}
                      className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-zinc-600">Marca *</label>
                    <input
                      type="text"
                      value={turnoNuevaMarca}
                      onChange={e => setTurnoNuevaMarca(e.target.value)}
                      placeholder="Ej: Toyota"
                      className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 bg-white"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-zinc-600">Modelo *</label>
                    <input
                      type="text"
                      value={turnoNuevoModelo}
                      onChange={e => setTurnoNuevoModelo(e.target.value)}
                      placeholder="Ej: Corolla"
                      className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Motivo del ingreso *</label>
              <textarea
                value={turnoMotivo}
                onChange={e => setTurnoMotivo(e.target.value)}
                placeholder="Ej: Cambio de aceite y filtros, revisión de frenos..."
                rows={3}
                className="border border-zinc-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-colors resize-none"
              />
            </div>

            <button
              onClick={handleEnviarTurno}
              disabled={enviandoTurno || !turnoMotivo.trim() ||
                (turnoVehiculo === 'nuevo' && (!turnoNuevaPatente.trim() || !turnoNuevaMarca.trim() || !turnoNuevoModelo.trim()))}
              className="flex items-center justify-center gap-2 bg-zinc-900 text-white rounded-xl px-5 py-3 text-sm font-medium hover:bg-zinc-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="size-3.5" />
              {enviandoTurno ? 'Enviando...' : 'Enviar solicitud'}
            </button>
          </div>
        </div>
      )}

      {/* Visor de documentos inline */}
      {boletaViewer && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90">
          <div className="flex items-center justify-between px-4 py-3 bg-zinc-900 shrink-0">
            <span className="text-white text-sm font-medium">
              {boletaViewer.tipo === 'factura' ? 'Factura' : 'Boleta'} · {boletaViewer.numero}
            </span>
            <button
              onClick={handleCerrarVisor}
              className="text-zinc-400 hover:text-white transition-colors p-1"
            >
              <X className="size-5" />
            </button>
          </div>
          <iframe
            src={boletaViewer.url}
            className="flex-1 w-full border-0"
            title="Documento"
          />
        </div>
      )}
    </div>
  );
}
