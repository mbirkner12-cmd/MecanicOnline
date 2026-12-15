import { NextResponse } from 'next/server';
import { createHmac } from 'crypto';

function makeToken(id: number): string {
  const secret = process.env.JWT_SECRET ?? 'mecaniconline-secret-key-2024';
  return createHmac('sha256', secret).update(`cot-pdf-${id}`).digest('hex').slice(0, 24);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
  return NextResponse.json({ token: makeToken(numId) });
}
