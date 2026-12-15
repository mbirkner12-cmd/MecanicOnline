import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ordenes_trabajo } from '@/lib/db/schema';
import { eq, and } from 'drizzle-orm';
import { getSession } from '@/lib/auth';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });

  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  // Clientes solo pueden ver sus propias boletas
  const whereClause = session.rol === 'cliente' && session.clienteId
    ? and(eq(ordenes_trabajo.id, numId), eq(ordenes_trabajo.cliente_id, session.clienteId))
    : eq(ordenes_trabajo.id, numId);

  const [row] = await db
    .select({ boleta_url: ordenes_trabajo.boleta_url })
    .from(ordenes_trabajo)
    .where(whereClause)
    .limit(1);

  if (!row) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  if (!row.boleta_url) return NextResponse.json({ error: 'Sin documento' }, { status: 404 });

  // Parsear el data URL: "data:<mime>;base64,<data>"
  const match = row.boleta_url.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return NextResponse.json({ error: 'Formato inválido' }, { status: 500 });

  const [, mimeType, base64Data] = match;
  const buffer = Buffer.from(base64Data, 'base64');

  return new Response(buffer, {
    headers: {
      'Content-Type': mimeType,
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
