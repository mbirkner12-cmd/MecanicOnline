"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EstadoBadgeOT, type EstadoOT } from "@/components/ordenes-trabajo/EstadoBadgeOT";
import { CambiarEstadoDialog } from "@/components/ordenes-trabajo/CambiarEstadoDialog";
import { FormOT, type FormOTValues, type InsumoItem } from "@/components/ordenes-trabajo/FormOT";
import { FormRecepcion, type FormRecepcionValues } from "@/components/recepcion/FormRecepcion";
import { ObservacionesOT, type ObservacionItem } from "@/components/ordenes-trabajo/ObservacionesOT";
import { ArrowLeft, Pencil, Car, User, Wrench, Calendar, FileText, Package, ClipboardCheck, FileDown, TrendingUp, DollarSign, CheckCircle2, Receipt, Tag } from "lucide-react";
import { CATEGORIAS_OT, type CategoriaKey } from "@/lib/categorias-ot";
import { RepuestosInventarioOT } from "@/components/ordenes-trabajo/RepuestosInventarioOT";
import { ResumenCostosOT } from "@/components/ordenes-trabajo/ResumenCostosOT";
import { GastosOT } from "@/components/ordenes-trabajo/GastosOT";
import { ChecklistOT } from "@/components/ordenes-trabajo/ChecklistOT";

// ── Types ──────────────────────────────────────────────────────────────────────
interface OTDetalle {
  id: number;
  numero: string;
  cotizacion_id: number;
  recepcion_id: number | null;
  vehiculo_id: number;
  cliente_id: number;
  mecanico_id: number | null;
  puesto_id: number | null;
  insumos: string;
  diagnostico: string | null;
  fecha_hora_inicio: string | null;
  fecha_hora_fin: string | null;
  horas_trabajadas: number | null;
  costo_mo_override: number | null;
  costo_mo_detalle: string | null;
  costo_total_override: number | null;
  costo_repuestos_cot: string | null;
  costo_repuestos_override: number | null;
  metodo_pago: string | null;
  pagado: boolean;
  categorias: string | null;
  estado: EstadoOT;
  created_at: string;
  updated_at: string;
  vehiculo: {
    id: number;
    patente: string;
    marca: string;
    modelo: string;
    anio: number;
    kilometraje_actual: number;
    modelo_id: number | null;
  } | null;
  cliente: {
    id: number;
    rut: string;
    nombre: string;
    telefono: string | null;
    correo: string | null;
  } | null;
  mecanico: {
    id: number;
    nombre: string;
    rut: string;
    tipo_pago: 'boleta' | 'contrato' | null;
    factor_boleta: number | null;
  } | null;
  puesto: {
    id: number;
    nombre: string;
    tipo: string;
  } | null;
  cotizacion: {
    id: number;
    numero: string;
    total: number;
    mano_de_obra_detalle: string | null;
    mano_de_obra_monto: number;
    repuestos: string;
    retiro_entrega_monto: number;
    estado: string;
  } | null;
  recepcion: {
    id: number;
    estado: string;
    fecha_hora_ingreso: string;
  } | null;
  observaciones: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────
function formatFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("es-CL", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatDuracion(inicio: string | null | undefined, fin: string | null | undefined): string {
  if (!inicio) return "—";
  const start = new Date(inicio);
  const end = fin ? new Date(fin) : new Date();
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return "—";
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} día${days !== 1 ? "s" : ""}`);
  if (hours > 0) parts.push(`${hours} h`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes} min`);
  return (fin ? "" : "~") + parts.join(" ");
}

function formatPesos(amount: number): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    minimumFractionDigits: 0,
  }).format(amount);
}

const SIGUIENTE_ESTADO_COMPLETO: Record<string, EstadoOT> = {
  creada: "en_reparacion",
  en_reparacion: "listo_para_entregar",
  listo_para_entregar: "entregado",
};

// ── Component ──────────────────────────────────────────────────────────────────
export default function OTDetallePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [ot, setOT] = useState<OTDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Editar diagnóstico inline
  const [editDiagnostico, setEditDiagnostico] = useState(false);
  const [diagnosticoTemp, setDiagnosticoTemp] = useState("");
  const [savingDiagnostico, setSavingDiagnostico] = useState(false);

  // Cambiar estado
  const [cambiarEstadoOpen, setCambiarEstadoOpen] = useState(false);
  const [cambiarEstadoLoading, setCambiarEstadoLoading] = useState(false);

  // Editar OT
  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  // Registrar recepción
  const [recepcionDialogOpen, setRecepcionDialogOpen] = useState(false);
  const [recepcionLoading, setRecepcionLoading] = useState(false);

  // Pago
  const [savingPago, setSavingPago] = useState(false);

  // Categorías (solo lectura)
  const [categoriasTemp, setCategoriasTemp] = useState<CategoriaKey[]>([]);

  const fetchOT = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/ordenes-trabajo/${id}`);
      if (!res.ok) {
        if (res.status === 404) {
          setError("Orden de trabajo no encontrada.");
          return;
        }
        throw new Error("Error al cargar");
      }
      const data = (await res.json()) as OTDetalle;
      setOT(data);
      setDiagnosticoTemp(data.diagnostico ?? "");
      try { setCategoriasTemp(JSON.parse(data.categorias ?? '[]') as CategoriaKey[]); } catch { setCategoriasTemp([]); }
    } catch {
      setError("No se pudo cargar la orden de trabajo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOT();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ── Guardar diagnóstico inline ────────────────────────────────────────────
  const handleGuardarDiagnostico = async () => {
    if (!ot) return;
    setSavingDiagnostico(true);
    try {
      const res = await fetch(`/api/ordenes-trabajo/${ot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diagnostico: diagnosticoTemp || null }),
      });
      if (!res.ok) throw new Error("Error al guardar");
      setEditDiagnostico(false);
      await fetchOT();
    } finally {
      setSavingDiagnostico(false);
    }
  };

  // ── Cambiar estado ────────────────────────────────────────────────────────
  const handleCambiarEstado = async (nuevoEstado: EstadoOT) => {
    if (!ot) return;
    setCambiarEstadoLoading(true);
    try {
      const res = await fetch(`/api/ordenes-trabajo/${ot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      if (!res.ok) throw new Error("Error al actualizar estado");
      setCambiarEstadoOpen(false);
      await fetchOT();
    } finally {
      setCambiarEstadoLoading(false);
    }
  };

  // ── Editar OT ─────────────────────────────────────────────────────────────
  const handleEditar = async (values: FormOTValues) => {
    if (!ot) return;
    setEditLoading(true);
    try {
      const res = await fetch(`/api/ordenes-trabajo/${ot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagnostico: values.diagnostico,
          mecanico_id: values.mecanico_id,
          puesto_id: values.puesto_id,
          insumos: values.insumos,
          fecha_hora_inicio: values.fecha_hora_inicio,
          fecha_hora_fin: values.fecha_hora_fin,
          categorias: values.categorias ?? null,
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Error al actualizar");
      }
      setEditOpen(false);
      await fetchOT();
    } finally {
      setEditLoading(false);
    }
  };

  // ── Registrar recepción desde OT programada ───────────────────────────────
  const handleRegistrarRecepcion = async (values: FormRecepcionValues) => {
    if (!ot) return;
    setRecepcionLoading(true);
    try {
      const res = await fetch("/api/recepciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patente: values.patente,
          marca: values.marca,
          modelo: values.modelo,
          anio: values.anio,
          kilometraje: values.kilometraje,
          nivel_bencina: values.nivel_bencina || null,
          foto_tablero_url: values.foto_tablero_url || null,
          fotos_urls: values.fotos_urls,
          rut_cliente: values.rut_cliente,
          nombre_cliente: values.nombre_cliente,
          telefono_cliente: values.telefono_cliente || null,
          direccion_cliente: values.direccion_cliente || null,
          vehiculo_id: values.vehiculo_id,
          cliente_id: values.cliente_id,
          mecanico_id: values.mecanico_id ? Number(values.mecanico_id) : null,
          puesto_id: values.puesto_id ? Number(values.puesto_id) : null,
          motivo_ingreso: values.motivo_ingreso || null,
          ot_id: ot.id,
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Error al registrar recepción");
      }
      setRecepcionDialogOpen(false);
      await fetchOT();
    } finally {
      setRecepcionLoading(false);
    }
  };

  // ── Actualizar pago ──────────────────────────────────────────────────────
  const handleActualizarPago = async (campos: { pagado?: boolean; metodo_pago?: string | null }) => {
    if (!ot) return;
    setSavingPago(true);
    try {
      const res = await fetch(`/api/ordenes-trabajo/${ot.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(campos),
      });
      if (!res.ok) throw new Error();
      setOT(prev => prev ? { ...prev, ...campos } : prev);
    } finally {
      setSavingPago(false);
    }
  };

  // ── Loading / Error states ────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col gap-6 animate-pulse">
        <div className="h-8 bg-zinc-100 rounded w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-40 bg-zinc-100 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !ot) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          href="/ordenes-trabajo"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="size-4" /> Volver
        </Link>
        <p className="text-red-600">{error || "Orden de trabajo no encontrada."}</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => router.push("/ordenes-trabajo")}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-bold text-zinc-900">{ot.numero}</h1>
                <EstadoBadgeOT estado={ot.estado} sinRecepcion={ot.recepcion_id === null} />
              </div>
              <p className="text-zinc-500 text-sm mt-0.5">
                Creada: {formatFecha(ot.created_at)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(ot.estado === 'listo_para_entregar' || ot.estado === 'entregado') && (
              <a
                href={`/api/ordenes-trabajo/${ot.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="outline" className="flex items-center gap-2">
                  <FileDown className="size-4" />
                  Descargar PDF
                </Button>
              </a>
            )}
            {ot.recepcion_id === null && (
              <Button
                variant="outline"
                onClick={() => setRecepcionDialogOpen(true)}
                className="flex items-center gap-2 border-cyan-300 text-cyan-700 hover:bg-cyan-50"
              >
                <ClipboardCheck className="size-4" />
                Registrar recepción
              </Button>
            )}
            {SIGUIENTE_ESTADO_COMPLETO[ot.estado] && (
              <Button
                variant="outline"
                onClick={() => setCambiarEstadoOpen(true)}
                className="flex items-center gap-2"
              >
                Cambiar estado
              </Button>
            )}
            <Button onClick={() => setEditOpen(true)} className="flex items-center gap-2">
              <Pencil className="size-4" />
              Editar
            </Button>
          </div>
        </div>

        {/* ── Categorías (solo lectura) ── */}
        {categoriasTemp.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl border border-zinc-200 bg-white">
            <div className="flex items-center gap-1.5 mr-1 text-xs font-medium text-zinc-500">
              <Tag className="size-3.5" />
              Tipo de trabajo
            </div>
            {categoriasTemp.map(key => {
              const cat = CATEGORIAS_OT.find(c => c.key === key);
              if (!cat) return null;
              return (
                <span key={key} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${cat.bg} ${cat.text}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${cat.dot}`} />
                  {cat.label}
                </span>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card Vehículo */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Car className="size-4 text-zinc-500" />
                Vehículo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Patente</dt>
                  <dd className="font-mono font-semibold text-zinc-900">
                    {ot.vehiculo?.patente ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Marca</dt>
                  <dd className="text-zinc-700">{ot.vehiculo?.marca ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Modelo</dt>
                  <dd className="text-zinc-700">{ot.vehiculo?.modelo ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Año</dt>
                  <dd className="text-zinc-700">{ot.vehiculo?.anio ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Km actual</dt>
                  <dd className="text-zinc-700">
                    {ot.vehiculo?.kilometraje_actual
                      ? `${ot.vehiculo.kilometraje_actual.toLocaleString("es-CL")} km`
                      : "—"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Card Cliente */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <User className="size-4 text-zinc-500" />
                Cliente
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Nombre</dt>
                  <dd className="font-medium text-zinc-900">
                    {ot.cliente?.nombre ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">RUT</dt>
                  <dd className="text-zinc-700">{ot.cliente?.rut ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Teléfono</dt>
                  <dd className="text-zinc-700">{ot.cliente?.telefono ?? "—"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Card Mecánico y Puesto */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Wrench className="size-4 text-zinc-500" />
                Mecánico y puesto asignados
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Mecánico</dt>
                  <dd className="text-zinc-700">
                    {ot.mecanico?.nombre ?? (
                      <span className="text-zinc-400">Sin asignar</span>
                    )}
                  </dd>
                </div>
                {ot.mecanico && (
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">RUT mecánico</dt>
                    <dd className="text-zinc-700">{ot.mecanico.rut}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-100 pt-2">
                  <dt className="text-zinc-500">Puesto</dt>
                  <dd className="text-zinc-700">
                    {ot.puesto ? (
                      <>
                        {ot.puesto.nombre}{" "}
                        <span className="text-zinc-400 text-xs">({ot.puesto.tipo})</span>
                      </>
                    ) : (
                      <span className="text-zinc-400">Sin asignar</span>
                    )}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Card Fechas */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Calendar className="size-4 text-zinc-500" />
                Fechas
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Inicio reparación</dt>
                  <dd className="text-zinc-700">{formatFecha(ot.fecha_hora_inicio)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Fin reparación</dt>
                  <dd className="text-zinc-700">{formatFecha(ot.fecha_hora_fin)}</dd>
                </div>
                {ot.fecha_hora_inicio && (
                  <div className="flex justify-between pt-1 border-t border-zinc-100">
                    <dt className="text-zinc-500 font-medium">Duración</dt>
                    <dd className="text-zinc-800 font-semibold">
                      {formatDuracion(ot.fecha_hora_inicio, ot.fecha_hora_fin)}
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Card Diagnóstico */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-sm">
              <span>Diagnóstico</span>
              {!editDiagnostico && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    setDiagnosticoTemp(ot.diagnostico ?? "");
                    setEditDiagnostico(true);
                  }}
                >
                  <Pencil className="size-3 mr-1" />
                  Editar diagnóstico
                </Button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {editDiagnostico ? (
              <div className="flex flex-col gap-3">
                <textarea
                  className="flex min-h-[80px] w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 resize-none"
                  value={diagnosticoTemp}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDiagnosticoTemp(v ? v.charAt(0).toUpperCase() + v.slice(1) : v);
                  }}
                  spellCheck={true}
                  autoCorrect="on"
                  autoCapitalize="sentences"
                  lang="es"
                  rows={4}
                  placeholder="Descripción del diagnóstico técnico..."
                />
                <div className="flex gap-2 justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditDiagnostico(false)}
                    disabled={savingDiagnostico}
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleGuardarDiagnostico}
                    disabled={savingDiagnostico}
                  >
                    {savingDiagnostico ? "Guardando..." : "Guardar"}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-700 whitespace-pre-wrap leading-relaxed">
                {ot.diagnostico || (
                  <span className="text-zinc-400 italic">Sin diagnóstico registrado.</span>
                )}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Card Insumos y materiales */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Package className="size-4 text-zinc-500" />
              Insumos y materiales
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(() => {
              let insumos: InsumoItem[] = [];
              try {
                insumos = JSON.parse(ot.insumos ?? "[]") as InsumoItem[];
              } catch {
                insumos = [];
              }
              if (insumos.length === 0) {
                return (
                  <p className="text-sm text-zinc-400 italic">Sin insumos registrados.</p>
                );
              }
              return (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100">
                      <th className="text-left py-1.5 text-xs font-semibold text-zinc-500 w-full">Detalle</th>
                      <th className="text-right py-1.5 text-xs font-semibold text-zinc-500 pr-2 whitespace-nowrap">Cant.</th>
                      <th className="text-left py-1.5 text-xs font-semibold text-zinc-500 whitespace-nowrap">Unidad</th>
                      <th className="text-right py-1.5 text-xs font-semibold text-zinc-500 whitespace-nowrap">P. unit.</th>
                      <th className="text-right py-1.5 text-xs font-semibold text-zinc-500 whitespace-nowrap">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {insumos.map((item, i) => (
                      <tr key={i} className="border-b border-zinc-50 last:border-0">
                        <td className="py-1.5 text-zinc-700">{item.detalle || "—"}</td>
                        <td className="py-1.5 text-zinc-700 text-right pr-2">{item.cantidad}</td>
                        <td className="py-1.5 text-zinc-500">{item.unidad}</td>
                        <td className="py-1.5 text-zinc-700 text-right">{item.precio_unitario ? formatPesos(item.precio_unitario) : "—"}</td>
                        <td className="py-1.5 text-zinc-700 text-right">{item.precio_unitario ? formatPesos(item.cantidad * item.precio_unitario) : "—"}</td>
                      </tr>
                    ))}
                    {insumos.some(i => i.precio_unitario) && (
                      <tr className="border-t border-zinc-200 bg-zinc-50">
                        <td colSpan={4} className="py-1.5 text-xs font-semibold text-zinc-600 text-right pr-2">Total insumos</td>
                        <td className="py-1.5 font-bold text-zinc-900 text-right">{formatPesos(insumos.reduce((s, i) => s + i.cantidad * (i.precio_unitario ?? 0), 0))}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              );
            })()}
          </CardContent>
        </Card>

        {/* Card Repuestos del inventario — visible desde que la OT está iniciada */}
        {(ot.estado === 'en_reparacion' || ot.estado === 'listo_para_entregar' || ot.estado === 'entregado') && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Package className="size-4 text-zinc-500" />
                Repuestos del inventario
              </CardTitle>
            </CardHeader>
            <CardContent>
              <RepuestosInventarioOT
                otId={ot.id}
                editable={ot.estado === 'en_reparacion'}
                modeloId={ot.vehiculo?.modelo_id ?? undefined}
                vehiculo={ot.vehiculo ? { marca: ot.vehiculo.marca, modelo: ot.vehiculo.modelo, anio: ot.vehiculo.anio } : undefined}
              />
            </CardContent>
          </Card>
        )}

        {/* Implementos y gastos del mecánico */}
        {(ot.estado === 'en_reparacion' || ot.estado === 'listo_para_entregar' || ot.estado === 'entregado') && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Receipt className="size-4 text-zinc-500" />
                Implementos y gastos del mecánico
              </CardTitle>
            </CardHeader>
            <CardContent>
              <GastosOT
                otId={ot.id}
                editable={false}
                jefeView={true}
              />
            </CardContent>
          </Card>
        )}

        {/* Detalle cotización */}
        {ot.cotizacion && (() => {
          const cot = ot.cotizacion!;
          let moItems: { detalle: string; monto: number }[] = [];
          let repItems: { detalle: string; cantidad: number; unidad: string; valor_unitario: number; monto_total: number }[] = [];
          try { moItems = JSON.parse(cot.mano_de_obra_detalle ?? "[]"); } catch { /* */ }
          try { repItems = JSON.parse(cot.repuestos ?? "[]"); } catch { /* */ }
          const totalNeto = cot.total ?? 0;
          return (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <FileText className="size-4 text-zinc-500" />
                    Cotización {cot.numero}
                  </div>
                  <Link href={`/cotizaciones/${cot.id}`} className="text-xs text-zinc-400 hover:text-zinc-700 font-normal underline">
                    Ver / editar
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {/* Mano de obra */}
                {moItems.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Mano de obra</p>
                    <div className="space-y-1">
                      {moItems.map((m, i) => (
                        <div key={i} className="flex justify-between">
                          <span className="text-zinc-600">{m.detalle}</span>
                          <span className="font-medium text-zinc-900">{formatPesos(m.monto)}</span>
                        </div>
                      ))}
                      {moItems.length > 1 && (
                        <div className="flex justify-between text-xs text-zinc-400 border-t border-zinc-100 pt-1">
                          <span>Subtotal MO</span>
                          <span>{formatPesos(cot.mano_de_obra_monto)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {moItems.length === 0 && cot.mano_de_obra_monto > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Mano de obra</span>
                    <span className="font-medium text-zinc-900">{formatPesos(cot.mano_de_obra_monto)}</span>
                  </div>
                )}

                {/* Repuestos */}
                {repItems.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Repuestos</p>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-zinc-400">
                          <th className="text-left font-normal pb-1">Detalle</th>
                          <th className="text-right font-normal pb-1">Cant.</th>
                          <th className="text-right font-normal pb-1">P. unit.</th>
                          <th className="text-right font-normal pb-1">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {repItems.map((r, i) => (
                          <tr key={i}>
                            <td className="py-1 text-zinc-700">{r.detalle}</td>
                            <td className="py-1 text-right text-zinc-500">{r.cantidad} {r.unidad}</td>
                            <td className="py-1 text-right text-zinc-500">{formatPesos(r.valor_unitario)}</td>
                            <td className="py-1 text-right font-medium text-zinc-900">{formatPesos(r.monto_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Retiro/entrega — siempre visible en el desglose */}
                <div className="flex justify-between">
                  <span className="text-zinc-600">Retiro y entrega</span>
                  <span className={`font-medium ${(cot.retiro_entrega_monto ?? 0) > 0 ? 'text-zinc-900' : 'text-zinc-400'}`}>
                    {formatPesos(cot.retiro_entrega_monto ?? 0)}
                  </span>
                </div>

                {/* Totales */}
                <div className="border-t border-zinc-200 pt-3 space-y-1">
                  <div className="flex justify-between font-semibold text-zinc-900">
                    <span>Total neto</span>
                    <span>{formatPesos(totalNeto)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>IVA 19%</span>
                    <span>{formatPesos(totalNeto * 0.19)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-zinc-900">
                    <span>Total con IVA</span>
                    <span>{formatPesos(totalNeto * 1.19)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })()}

        {/* Resumen de costos y rentabilidad */}
        {(ot.estado === "en_reparacion" || ot.estado === "listo_para_entregar" || ot.estado === "entregado") && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <TrendingUp className="size-4 text-zinc-500" />
                Rentabilidad de la OT
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResumenCostosOT
                otId={ot.id}
                cotizacion={ot.cotizacion}
                fechaInicio={ot.fecha_hora_inicio}
                fechaFin={ot.fecha_hora_fin}
                horasTrabajadas={ot.horas_trabajadas}
                costoMoOverride={ot.costo_mo_override}
                costoMoDetalle={ot.costo_mo_detalle}
                costoTotalOverride={ot.costo_total_override}
                costoRepuestosCot={ot.costo_repuestos_cot}
                costoRepuestosOverride={ot.costo_repuestos_override}
                factorBoleta={ot.mecanico?.tipo_pago === 'boleta' ? (ot.mecanico.factor_boleta ?? 0) : 0}
              />
            </CardContent>
          </Card>
        )}

        {/* Cobro */}
        {(ot.estado === 'listo_para_entregar' || ot.estado === 'entregado') && (
          <Card className={ot.pagado ? 'border-green-200' : 'border-amber-200'}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <DollarSign className="size-4 text-zinc-500" />
                Cobro
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {/* Total a cobrar */}
                <div className="flex-1">
                  <p className="text-xs text-zinc-500 mb-1">Total a cobrar (con IVA)</p>
                  <p className="text-2xl font-bold text-zinc-900">
                    {ot.cotizacion
                      ? new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(ot.cotizacion.total * 1.19)
                      : '—'}
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Neto: {ot.cotizacion ? new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(ot.cotizacion.total) : '—'}
                  </p>
                </div>

                {/* Método de pago */}
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-500 font-medium">Método de pago</label>
                  <select
                    value={ot.metodo_pago ?? ''}
                    disabled={savingPago}
                    onChange={e => handleActualizarPago({ metodo_pago: e.target.value || null })}
                    className="border border-zinc-200 rounded-lg px-3 py-2 text-sm text-zinc-700 bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900 disabled:opacity-50 w-44"
                  >
                    <option value="">Sin especificar</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="transferencia">Transferencia</option>
                    <option value="debito">Débito</option>
                    <option value="credito">Crédito</option>
                  </select>
                </div>

                {/* Pagado toggle */}
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-500 font-medium">Estado de pago</label>
                  <button
                    disabled={savingPago}
                    onClick={() => handleActualizarPago({ pagado: !ot.pagado })}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ${
                      ot.pagado
                        ? 'bg-green-100 text-green-800 hover:bg-green-200'
                        : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                    }`}
                  >
                    <CheckCircle2 className={`size-4 ${ot.pagado ? 'text-green-600' : 'text-amber-400'}`} />
                    {ot.pagado ? 'Pagado' : 'Pendiente de pago'}
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Checklist de entrega */}
        {(ot.estado === 'en_reparacion' || ot.estado === 'listo_para_entregar' || ot.estado === 'entregado') && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="size-4 text-zinc-500" />
                Checklist de entrega
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ChecklistOT
                otId={ot.id}
                editable={ot.estado === 'en_reparacion' || ot.estado === 'listo_para_entregar'}
              />
            </CardContent>
          </Card>
        )}

        {/* Observaciones del vehículo */}
        <ObservacionesOT
          otId={ot.id}
          initialObservaciones={(() => { try { return JSON.parse(ot.observaciones ?? '[]') as ObservacionItem[]; } catch { return []; } })()}
          editable={ot.estado === 'en_reparacion'}
        />
      </div>

      {/* Dialog Cambiar Estado */}
      {ot && SIGUIENTE_ESTADO_COMPLETO[ot.estado] && (
        <CambiarEstadoDialog
          ot={ot}
          open={cambiarEstadoOpen}
          onOpenChange={(o) => { if (!o) setCambiarEstadoOpen(false); }}
          onConfirm={handleCambiarEstado}
          loading={cambiarEstadoLoading}
          jefeOnly={false}
          sinRecepcion={ot.recepcion_id === null}
        />
      )}

      {/* Dialog Registrar Recepción */}
      <Dialog open={recepcionDialogOpen} onOpenChange={(o) => { if (!o) setRecepcionDialogOpen(false); }}>
        <DialogContent className="max-w-5xl max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Registrar recepción — {ot?.numero}</DialogTitle>
          </DialogHeader>
          {ot && (
            <FormRecepcion
              mode="create"
              loading={recepcionLoading}
              onCancel={() => setRecepcionDialogOpen(false)}
              onSubmit={handleRegistrarRecepcion}
              initialValues={{
                vehiculo_id: ot.vehiculo_id,
                patente: ot.vehiculo?.patente ?? "",
                marca: ot.vehiculo?.marca ?? "",
                modelo: ot.vehiculo?.modelo ?? "",
                anio: String(ot.vehiculo?.anio ?? ""),
                cliente_id: ot.cliente_id,
                nombre_cliente: ot.cliente?.nombre ?? "",
                telefono_cliente: ot.cliente?.telefono ?? "",
                rut_cliente: ot.cliente?.rut ?? "",
                kilometraje: "",
                nivel_bencina: "",
                fotos_urls: [],
                mecanico_id: "",
                puesto_id: "",
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Editar OT */}
      <Dialog open={editOpen} onOpenChange={(o) => { if (!o) setEditOpen(false); }}>
        <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar OT — {ot.numero}</DialogTitle>
          </DialogHeader>
          <FormOT
            mode="edit"
            cotizacionId={ot.cotizacion_id}
            otId={ot.id}
            initialValues={{
              cotizacion_id: ot.cotizacion_id,
              recepcion_id: ot.recepcion_id,
              vehiculo_id: ot.vehiculo_id,
              cliente_id: ot.cliente_id,
              mecanico_id: ot.mecanico_id,
              puesto_id: ot.puesto_id,
              insumos: (() => { try { return JSON.parse(ot.insumos ?? '[]') as InsumoItem[]; } catch { return []; } })(),
              diagnostico: ot.diagnostico,
              fecha_hora_inicio: ot.fecha_hora_inicio,
              fecha_hora_fin: ot.fecha_hora_fin,
              categorias: (() => { try { return JSON.parse(ot.categorias ?? '[]'); } catch { return []; } })(),
            }}
            loading={editLoading}
            onCancel={() => setEditOpen(false)}
            onSubmit={handleEditar}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
