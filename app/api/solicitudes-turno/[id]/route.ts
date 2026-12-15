import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { solicitudes_turno, eventos_calendario, clientes, vehiculos } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });

  const body = await request.json() as {
    estado: 'aceptada' | 'rechazada';
    nota_taller?: string;
  };

  if (!body.estado || !['aceptada', 'rechazada'].includes(body.estado)) {
    return NextResponse.json({ error: 'estado inválido' }, { status: 400 });
  }

  const [updated] = await db
    .update(solicitudes_turno)
    .set({
      estado: body.estado,
      nota_taller: body.nota_taller || null,
      updated_at: sql`(datetime('now'))`,
    })
    .where(eq(solicitudes_turno.id, numId))
    .returning();

  if (!updated) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });

  // Si fue aceptada, crear evento en calendario
  if (body.estado === 'aceptada') {
    const details = await db
      .select({
        cliente_nombre: clientes.nombre,
        vehiculo_patente: vehiculos.patente,
        vehiculo_marca: vehiculos.marca,
        vehiculo_modelo: vehiculos.modelo,
        motivo: solicitudes_turno.motivo,
        hora_preferida: solicitudes_turno.hora_preferida,
      })
      .from(solicitudes_turno)
      .leftJoin(clientes, eq(solicitudes_turno.cliente_id, clientes.id))
      .leftJoin(vehiculos, eq(solicitudes_turno.vehiculo_id, vehiculos.id))
      .where(eq(solicitudes_turno.id, numId))
      .limit(1);

    if (details[0]) {
      const d = details[0];
      const titulo = d.vehiculo_patente
        ? `${d.vehiculo_patente} · ${d.cliente_nombre ?? 'Cliente'}`
        : `Turno · ${d.cliente_nombre ?? 'Cliente'}`;
      const descripcion = [
        d.motivo,
        d.hora_preferida ? `Hora preferida: ${d.hora_preferida}` : null,
        d.vehiculo_marca ? `${d.vehiculo_marca} ${d.vehiculo_modelo ?? ''}`.trim() : null,
      ].filter(Boolean).join(' · ');

      await db.insert(eventos_calendario).values({
        fecha: updated.fecha_solicitada,
        titulo,
        tipo: 'solicitud_turno',
        descripcion,
      });
    }
  }

  return NextResponse.json(updated);
}
