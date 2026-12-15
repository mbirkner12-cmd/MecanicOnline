import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ordenes_trabajo, cotizaciones, vehiculos, mecanicos, recepciones } from '@/lib/db/schema';
import { eq, desc, inArray, and, ne } from 'drizzle-orm';
import { getSession } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getSession();
    if (!session || session.rol !== 'cliente' || !session.clienteId) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const clienteId = session.clienteId;

    // Vehículos del cliente
    const vehRows = await db
      .select({
        id: vehiculos.id,
        patente: vehiculos.patente,
        marca: vehiculos.marca,
        modelo: vehiculos.modelo,
        anio: vehiculos.anio,
        kilometraje_actual: vehiculos.kilometraje_actual,
      })
      .from(vehiculos)
      .where(eq(vehiculos.cliente_id, clienteId));

    if (vehRows.length === 0) {
      return NextResponse.json({ vehiculos: [] });
    }

    const vehiculoIds = vehRows.map(v => v.id);

    // OTs de esos vehículos
    const otRows = await db
      .select({
        id: ordenes_trabajo.id,
        numero: ordenes_trabajo.numero,
        estado: ordenes_trabajo.estado,
        fecha_hora_inicio: ordenes_trabajo.fecha_hora_inicio,
        fecha_hora_fin: ordenes_trabajo.fecha_hora_fin,
        diagnostico: ordenes_trabajo.diagnostico,
        categorias: ordenes_trabajo.categorias,
        vehiculo_id: ordenes_trabajo.vehiculo_id,
        mecanico_nombre: mecanicos.nombre,
        cot_total: cotizaciones.total,
        cot_mo_detalle: cotizaciones.mano_de_obra_detalle,
        cot_repuestos: cotizaciones.repuestos,
        recepcion_motivo: recepciones.motivo_ingreso,
        km_proxima_mantencion: recepciones.km_proxima_mantencion,
        proxima_mantencion_nota: recepciones.proxima_mantencion_nota,
        pagado: ordenes_trabajo.pagado,
        tipo_documento: ordenes_trabajo.tipo_documento,
        boleta_url: ordenes_trabajo.boleta_url,
        plazo_pago: ordenes_trabajo.plazo_pago,
      })
      .from(ordenes_trabajo)
      .leftJoin(cotizaciones, eq(ordenes_trabajo.cotizacion_id, cotizaciones.id))
      .leftJoin(mecanicos, eq(ordenes_trabajo.mecanico_id, mecanicos.id))
      .leftJoin(recepciones, eq(ordenes_trabajo.recepcion_id, recepciones.id))
      .where(eq(ordenes_trabajo.cliente_id, clienteId))
      .orderBy(desc(ordenes_trabajo.fecha_hora_inicio));

    // Cotizaciones pendientes (sin OT o sin aceptar) de esos vehículos
    const cotRows = await db
      .select({
        id: cotizaciones.id,
        numero: cotizaciones.numero,
        total: cotizaciones.total,
        estado: cotizaciones.estado,
        vehiculo_id: cotizaciones.vehiculo_id,
        created_at: cotizaciones.created_at,
        mano_de_obra_detalle: cotizaciones.mano_de_obra_detalle,
        repuestos: cotizaciones.repuestos,
      })
      .from(cotizaciones)
      .where(and(
        inArray(cotizaciones.vehiculo_id, vehiculoIds),
        ne(cotizaciones.estado, 'rechazada'),
        ne(cotizaciones.estado, 'vencida'),
      ))
      .orderBy(desc(cotizaciones.created_at));

    // Agrupar OTs por vehículo
    const otsPorVehiculo: Record<number, typeof otRows> = {};
    for (const ot of otRows) {
      if (!otsPorVehiculo[ot.vehiculo_id]) otsPorVehiculo[ot.vehiculo_id] = [];
      otsPorVehiculo[ot.vehiculo_id].push(ot);
    }

    // Agrupar cotizaciones por vehículo (solo pendientes, sin OT aún)
    const cotsPorVehiculo: Record<number, typeof cotRows> = {};
    for (const cot of cotRows) {
      if (cot.estado === 'aceptada') continue;
      if (!cotsPorVehiculo[cot.vehiculo_id]) cotsPorVehiculo[cot.vehiculo_id] = [];
      cotsPorVehiculo[cot.vehiculo_id].push(cot);
    }

    const result = vehRows.map(v => ({
      ...v,
      ots: otsPorVehiculo[v.id] ?? [],
      cotizaciones_pendientes: cotsPorVehiculo[v.id] ?? [],
    }));

    return NextResponse.json({ vehiculos: result });
  } catch (error) {
    console.error('GET /api/cliente/historial error:', error);
    return NextResponse.json({ error: 'Error al obtener historial' }, { status: 500 });
  }
}
