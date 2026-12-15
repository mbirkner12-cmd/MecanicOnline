import { NextResponse } from 'next/server';
import { createHmac } from 'crypto';

function makeToken(id: number): string {
  const secret = process.env.JWT_SECRET ?? 'mecaniconline-secret-key-2024';
  return createHmac('sha256', secret).update(`cot-pdf-${id}`).digest('hex').slice(0, 24);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const numId = parseInt(id, 10);
    if (isNaN(numId)) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const origin = new URL(request.url).origin;
    const token = makeToken(numId);
    const url = `${origin}/api/cotizaciones/${numId}/pdf-public?t=${token}`;

    return NextResponse.json({ url });
  } catch (error) {
    console.error('POST /api/cotizaciones/[id]/pdf-share error:', error);
    return NextResponse.json({ error: 'Error al generar enlace del PDF' }, { status: 500 });
  }
}
