import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ordenes_trabajo, vehiculos, cotizaciones } from '@/lib/db/schema';
import { eq, inArray, desc, and } from 'drizzle-orm';
import { getSession } from '@/lib/auth';

export async function GET() {
  const session = await getSession();
  if (!session || session.rol !== 'cliente' || !session.clienteId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const rows = await db
    .select({
      id: ordenes_trabajo.id,
      numero: ordenes_trabajo.numero,
      estado: ordenes_trabajo.estado,
      pagado: ordenes_trabajo.pagado,
      tipo_documento: ordenes_trabajo.tipo_documento,
      boleta_url: ordenes_trabajo.boleta_url,
      plazo_pago: ordenes_trabajo.plazo_pago,
      fecha_hora_fin: ordenes_trabajo.fecha_hora_fin,
      fecha_hora_inicio: ordenes_trabajo.fecha_hora_inicio,
      updated_at: ordenes_trabajo.updated_at,
      vehiculo: {
        id: vehiculos.id,
        patente: vehiculos.patente,
        marca: vehiculos.marca,
        modelo: vehiculos.modelo,
      },
      cot_total: cotizaciones.total,
    })
    .from(ordenes_trabajo)
    .leftJoin(vehiculos, eq(ordenes_trabajo.vehiculo_id, vehiculos.id))
    .leftJoin(cotizaciones, eq(ordenes_trabajo.cotizacion_id, cotizaciones.id))
    .where(and(
      eq(ordenes_trabajo.cliente_id, session.clienteId),
      inArray(ordenes_trabajo.estado, ['listo_para_entregar', 'entregado']),
    ))
    .orderBy(desc(ordenes_trabajo.updated_at));

  return NextResponse.json(rows);
}
