import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { solicitudes_turno, vehiculos, clientes } from '@/lib/db/schema';
import { eq, desc } from 'drizzle-orm';
import { getSession } from '@/lib/auth';

export async function GET() {
  const session = await getSession();
  if (!session || session.rol !== 'cliente' || !session.clienteId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const rows = await db
    .select({
      id: solicitudes_turno.id,
      fecha_solicitada: solicitudes_turno.fecha_solicitada,
      hora_preferida: solicitudes_turno.hora_preferida,
      motivo: solicitudes_turno.motivo,
      estado: solicitudes_turno.estado,
      nota_taller: solicitudes_turno.nota_taller,
      created_at: solicitudes_turno.created_at,
      vehiculo: {
        id: vehiculos.id,
        patente: vehiculos.patente,
        marca: vehiculos.marca,
        modelo: vehiculos.modelo,
      },
    })
    .from(solicitudes_turno)
    .leftJoin(vehiculos, eq(solicitudes_turno.vehiculo_id, vehiculos.id))
    .where(eq(solicitudes_turno.cliente_id, session.clienteId))
    .orderBy(desc(solicitudes_turno.created_at));

  return NextResponse.json(rows);
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.rol !== 'cliente' || !session.clienteId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await request.json() as {
    vehiculo_id?: number;
    nuevo_vehiculo?: { patente: string; marca: string; modelo: string; anio?: number };
    fecha_solicitada: string;
    hora_preferida?: string;
    motivo: string;
  };

  if (!body.fecha_solicitada || !body.motivo?.trim()) {
    return NextResponse.json({ error: 'Fecha y motivo son requeridos' }, { status: 400 });
  }

  let vehiculoId: number | null = body.vehiculo_id ?? null;

  // Si el cliente ingresó un vehículo nuevo, crearlo vinculado a su cliente_id
  if (body.nuevo_vehiculo) {
    const nv = body.nuevo_vehiculo;
    if (!nv.patente || !nv.marca || !nv.modelo) {
      return NextResponse.json({ error: 'Patente, marca y modelo son requeridos para el vehículo nuevo' }, { status: 400 });
    }
    // Obtener el cliente_id real del cliente (linked by session.clienteId)
    const clienteRow = await db.select({ id: clientes.id }).from(clientes).where(eq(clientes.id, session.clienteId)).limit(1);
    if (!clienteRow[0]) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

    const [newVeh] = await db.insert(vehiculos).values({
      patente: nv.patente.trim().toUpperCase(),
      marca: nv.marca.trim(),
      modelo: nv.modelo.trim(),
      anio: nv.anio ?? new Date().getFullYear(),
      kilometraje_actual: 0,
      cliente_id: session.clienteId,
    }).returning();
    vehiculoId = newVeh.id;
  }

  const [row] = await db.insert(solicitudes_turno).values({
    cliente_id: session.clienteId,
    vehiculo_id: vehiculoId,
    fecha_solicitada: body.fecha_solicitada,
    hora_preferida: body.hora_preferida || null,
    motivo: body.motivo.trim(),
  }).returning();

  // Incluir datos del vehículo en la respuesta para actualizar el estado del cliente
  if (vehiculoId) {
    const veh = await db.select({ id: vehiculos.id, patente: vehiculos.patente, marca: vehiculos.marca, modelo: vehiculos.modelo }).from(vehiculos).where(eq(vehiculos.id, vehiculoId)).limit(1);
    return NextResponse.json({ ...row, vehiculo: veh[0] ?? null }, { status: 201 });
  }

  return NextResponse.json({ ...row, vehiculo: null }, { status: 201 });
}
