import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ordenes_trabajo, cotizaciones, ot_repuestos, repuestos as repuestosTable, configuracion, vehiculos, clientes, mecanicos, facturas_compra } from '@/lib/db/schema';
import { eq, inArray, sql, isNotNull } from 'drizzle-orm';

export async function GET() {
  try {
    // Valor hora desde configuración
    const cfg = await db.select().from(configuracion);
    const valorHora = parseInt(cfg.find(c => c.clave === 'valor_hora')?.valor ?? '0') || 0;

    // OTs terminadas o listas
    const ots = await db
      .select({
        id: ordenes_trabajo.id,
        numero: ordenes_trabajo.numero,
        estado: ordenes_trabajo.estado,
        fecha_hora_inicio: ordenes_trabajo.fecha_hora_inicio,
        fecha_hora_fin: ordenes_trabajo.fecha_hora_fin,
        horas_trabajadas: ordenes_trabajo.horas_trabajadas,
        costo_mo_override: ordenes_trabajo.costo_mo_override,
        costo_repuestos_cot: ordenes_trabajo.costo_repuestos_cot,
        costo_repuestos_override: ordenes_trabajo.costo_repuestos_override,
        costo_total_override: ordenes_trabajo.costo_total_override,
        updated_at: ordenes_trabajo.updated_at,
        mecanico_id: ordenes_trabajo.mecanico_id,
        vehiculo_patente: vehiculos.patente,
        vehiculo_marca: vehiculos.marca,
        vehiculo_modelo: vehiculos.modelo,
        cliente_nombre: clientes.nombre,
        mecanico_nombre: mecanicos.nombre,
        cot_total: cotizaciones.total,
        cot_mo: cotizaciones.mano_de_obra_monto,
        categorias: ordenes_trabajo.categorias,
        cot_mo_detalle: cotizaciones.mano_de_obra_detalle,
        cot_retiro: cotizaciones.retiro_entrega_monto,
        cot_repuestos: cotizaciones.repuestos,
        incluir_en_eerr: ordenes_trabajo.incluir_en_eerr,
      })
      .from(ordenes_trabajo)
      .leftJoin(cotizaciones, eq(ordenes_trabajo.cotizacion_id, cotizaciones.id))
      .leftJoin(vehiculos, eq(ordenes_trabajo.vehiculo_id, vehiculos.id))
      .leftJoin(clientes, eq(ordenes_trabajo.cliente_id, clientes.id))
      .leftJoin(mecanicos, eq(ordenes_trabajo.mecanico_id, mecanicos.id))
      .where(inArray(ordenes_trabajo.estado, ['listo_para_entregar', 'entregado']));

    if (ots.length === 0) {
      return NextResponse.json({ ots: [], valorHora, costoRepuestosPorOT: {}, repuestosDetalle: [], facturas: [], mecanicoFactores: {} });
    }

    // Costos de repuestos de inventario agrupados por OT
    const otIds = ots.map(o => o.id);
    const repRows = await db
      .select({
        ot_id: ot_repuestos.ot_id,
        costo: sql<number>`SUM(${ot_repuestos.cantidad} * ${ot_repuestos.precio_costo_snapshot})`,
        venta: sql<number>`SUM(${ot_repuestos.cantidad} * ${ot_repuestos.precio_venta_snapshot})`,
      })
      .from(ot_repuestos)
      .where(inArray(ot_repuestos.ot_id, otIds))
      .groupBy(ot_repuestos.ot_id);

    const costoRepuestosPorOT: Record<number, { costo: number; venta: number }> = {};
    for (const r of repRows) {
      costoRepuestosPorOT[r.ot_id] = { costo: r.costo ?? 0, venta: r.venta ?? 0 };
    }

    // Detalle individual de repuestos por OT (sin agrupar)
    const repuestosDetalle = await db
      .select({
        ot_id: ot_repuestos.ot_id,
        nombre: repuestosTable.nombre,
        cantidad: ot_repuestos.cantidad,
        precio_costo_snapshot: ot_repuestos.precio_costo_snapshot,
      })
      .from(ot_repuestos)
      .leftJoin(repuestosTable, eq(ot_repuestos.repuesto_id, repuestosTable.id))
      .where(inArray(ot_repuestos.ot_id, otIds));

    // Facturas de compra asociadas a OTs
    const facturasRaw = await db
      .select({
        id: facturas_compra.id,
        ot_id: facturas_compra.ot_id,
        numero: facturas_compra.numero,
        proveedor_nombre: facturas_compra.proveedor_nombre,
        fecha_emision: facturas_compra.fecha_emision,
        total_neto: facturas_compra.total_neto,
        total: facturas_compra.total,
        pdf_url: facturas_compra.pdf_url,
        items: facturas_compra.items,
      })
      .from(facturas_compra)
      .where(isNotNull(facturas_compra.ot_id));

    const facturas = facturasRaw.filter(f => f.ot_id !== null && otIds.includes(f.ot_id));

    // Factores boleta por mecánico
    const mecanicoRows = await db
      .select({
        id: mecanicos.id,
        tipo_pago: mecanicos.tipo_pago,
        factor_boleta: mecanicos.factor_boleta,
      })
      .from(mecanicos);

    const mecanicoFactores: Record<number, { tipo_pago: string; factor_boleta: number }> = {};
    for (const m of mecanicoRows) {
      mecanicoFactores[m.id] = { tipo_pago: m.tipo_pago, factor_boleta: m.factor_boleta };
    }

    return NextResponse.json({ ots, valorHora, costoRepuestosPorOT, repuestosDetalle, facturas, mecanicoFactores });
  } catch (error) {
    console.error('GET /api/rentabilidad error:', error);
    return NextResponse.json({ error: 'Error al obtener datos de rentabilidad' }, { status: 500 });
  }
}
