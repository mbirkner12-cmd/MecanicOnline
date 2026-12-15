import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ordenes_trabajo } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const otIdRaw = formData.get('ot_id') as string | null;

    if (!file) {
      return NextResponse.json({ error: 'No se recibió ningún archivo' }, { status: 400 });
    }
    if (!otIdRaw || isNaN(parseInt(otIdRaw, 10))) {
      return NextResponse.json({ error: 'ID de OT inválido' }, { status: 400 });
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Solo se aceptan archivos PDF o imágenes' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');
    const dataUrl = `data:${file.type};base64,${base64Data}`;

    const otId = parseInt(otIdRaw, 10);
    await db
      .update(ordenes_trabajo)
      .set({ boleta_url: dataUrl, updated_at: sql`(datetime('now'))` })
      .where(eq(ordenes_trabajo.id, otId));

    return NextResponse.json({ url: dataUrl }, { status: 201 });
  } catch (error) {
    console.error('POST /api/boleta-upload error:', error);
    return NextResponse.json({ error: 'Error al subir el archivo' }, { status: 500 });
  }
}
