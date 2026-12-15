import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { solicitudes_turno, clientes, vehiculos } from '@/lib/db/schema';
import { eq, desc } from 'drizzle-orm';

export async function GET() {
  const rows = await db
    .select({
      id: solicitudes_turno.id,
      fecha_solicitada: solicitudes_turno.fecha_solicitada,
      hora_preferida: solicitudes_turno.hora_preferida,
      motivo: solicitudes_turno.motivo,
      estado: solicitudes_turno.estado,
      nota_taller: solicitudes_turno.nota_taller,
      created_at: solicitudes_turno.created_at,
      cliente: {
        id: clientes.id,
        nombre: clientes.nombre,
        telefono: clientes.telefono,
      },
      vehiculo: {
        id: vehiculos.id,
        patente: vehiculos.patente,
        marca: vehiculos.marca,
        modelo: vehiculos.modelo,
        anio: vehiculos.anio,
      },
    })
    .from(solicitudes_turno)
    .leftJoin(clientes, eq(solicitudes_turno.cliente_id, clientes.id))
    .leftJoin(vehiculos, eq(solicitudes_turno.vehiculo_id, vehiculos.id))
    .orderBy(desc(solicitudes_turno.created_at));

  return NextResponse.json(rows);
}
