import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { recepciones, vehiculos, clientes, mecanicos, puestos, cotizaciones, ordenes_trabajo } from '@/lib/db/schema';
import { eq, inArray, sql, desc } from 'drizzle-orm';

export async function GET() {
  try {
    const result = await db
      .select({
        id: recepciones.id,
        vehiculo_id: recepciones.vehiculo_id,
        cliente_id: recepciones.cliente_id,
        fecha_hora_ingreso: recepciones.fecha_hora_ingreso,
        kilometraje: recepciones.kilometraje,
        nivel_bencina: recepciones.nivel_bencina,
        foto_tablero_url: recepciones.foto_tablero_url,
        fotos_urls: recepciones.fotos_urls,
        mecanico_id: recepciones.mecanico_id,
        puesto_id: recepciones.puesto_id,
        estado: recepciones.estado,
        diagnostico_mecanico: recepciones.diagnostico_mecanico,
        motivo_ingreso: recepciones.motivo_ingreso,
        km_proxima_mantencion: recepciones.km_proxima_mantencion,
        proxima_mantencion_nota: recepciones.proxima_mantencion_nota,
        created_at: recepciones.created_at,
        updated_at: recepciones.updated_at,
        vehiculo: {
          id: vehiculos.id,
          patente: vehiculos.patente,
          marca: vehiculos.marca,
          modelo: vehiculos.modelo,
          anio: vehiculos.anio,
          kilometraje_actual: vehiculos.kilometraje_actual,
          revision_tecnica_vencimiento: vehiculos.revision_tecnica_vencimiento,
          permiso_circulacion_vencimiento: vehiculos.permiso_circulacion_vencimiento,
        },
        cliente: {
          id: clientes.id,
          rut: clientes.rut,
          nombre: clientes.nombre,
          telefono: clientes.telefono,
          correo: clientes.correo,
          direccion: clientes.direccion,
          whatsapp: clientes.whatsapp,
        },
        mecanico: {
          id: mecanicos.id,
          nombre: mecanicos.nombre,
          rut: mecanicos.rut,
        },
        puesto: {
          id: puestos.id,
          nombre: puestos.nombre,
          tipo: puestos.tipo,
        },
      })
      .from(recepciones)
      .leftJoin(vehiculos, eq(recepciones.vehiculo_id, vehiculos.id))
      .leftJoin(clientes, eq(recepciones.cliente_id, clientes.id))
      .leftJoin(mecanicos, eq(recepciones.mecanico_id, mecanicos.id))
      .leftJoin(puestos, eq(recepciones.puesto_id, puestos.id))
      .orderBy(desc(recepciones.created_at));

    // Sincronizar recepciones cuya OT ya fue entregada pero el estado no refleja eso.
    // La OT puede vincularse a la recepción directamente (OT.recepcion_id) o
    // indirectamente vía cotización (OT.cotizacion_id → cotizacion.recepcion_id).
    const recepcionesActivas = result.filter((r) => r.estado === 'con_ot_activa');
    if (recepcionesActivas.length > 0) {
      const ids = recepcionesActivas.map((r) => r.id);
      const toFixIds = new Set<number>();

      // Path 1: OT.recepcion_id apunta directamente a la recepción
      const viaDirecta = await db
        .select({ recepcion_id: ordenes_trabajo.recepcion_id, estado: ordenes_trabajo.estado })
        .from(ordenes_trabajo)
        .where(inArray(ordenes_trabajo.recepcion_id, ids));
      for (const row of viaDirecta) {
        if (row.estado === 'entregado' && row.recepcion_id !== null) {
          toFixIds.add(row.recepcion_id);
        }
      }

      // Path 2: OT.cotizacion_id → cotizacion.recepcion_id apunta a la recepción
      const viaCotizacion = await db
        .select({ recepcion_id: cotizaciones.recepcion_id, estado: ordenes_trabajo.estado })
        .from(ordenes_trabajo)
        .leftJoin(cotizaciones, eq(ordenes_trabajo.cotizacion_id, cotizaciones.id))
        .where(inArray(cotizaciones.recepcion_id, ids));
      for (const row of viaCotizacion) {
        if (row.estado === 'entregado' && row.recepcion_id !== null) {
          toFixIds.add(row.recepcion_id);
        }
      }

      if (toFixIds.size > 0) {
        const fixList = Array.from(toFixIds);
        await db
          .update(recepciones)
          .set({ estado: 'entregado', updated_at: sql`(datetime('now'))` })
          .where(inArray(recepciones.id, fixList));
        for (const r of result) {
          if (toFixIds.has(r.id)) r.estado = 'entregado';
        }
      }
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('GET /api/recepciones error:', error);
    return NextResponse.json({ error: 'Error al obtener recepciones' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      patente,
      marca,
      modelo,
      anio,
      vin,
      kilometraje,
      nivel_bencina,
      foto_tablero_url,
      fotos_urls,
      rut_cliente,
      nombre_cliente,
      telefono_cliente,
      direccion_cliente,
      mecanico_id,
      puesto_id,
      vehiculo_id: bodyVehiculoId,
      cliente_id: bodyClienteId,
      revision_tecnica_url,
      revision_tecnica_vencimiento,
      permiso_circulacion_url,
      permiso_circulacion_vencimiento,
      motivo_ingreso,
      km_proxima_mantencion,
      proxima_mantencion_nota,
      cotizacion_id,
      ot_id,
    } = body;

    if (!patente || !marca || !modelo || !anio || kilometraje === undefined) {
      return NextResponse.json(
        { error: 'Patente, marca, modelo, año y kilometraje son requeridos' },
        { status: 400 }
      );
    }

    if (!nombre_cliente) {
      return NextResponse.json(
        { error: 'El nombre del cliente es requerido' },
        { status: 400 }
      );
    }

    let clienteId: number = bodyClienteId;
    let vehiculoId: number = bodyVehiculoId;

    // 1. Resolver cliente
    if (!clienteId) {
      const existingCliente = rut_cliente
        ? await db.select().from(clientes).where(eq(clientes.rut, rut_cliente)).limit(1)
        : [];

      if (existingCliente.length > 0) {
        // Actualizar datos del cliente existente
        const [updatedCliente] = await db
          .update(clientes)
          .set({
            nombre: nombre_cliente,
            telefono: telefono_cliente || null,
            direccion: direccion_cliente || null,
            whatsapp: telefono_cliente || null,
          })
          .where(eq(clientes.id, existingCliente[0].id))
          .returning();
        clienteId = updatedCliente.id;
      } else {
        // Crear nuevo cliente
        const [newCliente] = await db
          .insert(clientes)
          .values({
            rut: rut_cliente || null,
            nombre: nombre_cliente,
            telefono: telefono_cliente || null,
            direccion: direccion_cliente || null,
            whatsapp: telefono_cliente || null,
          })
          .returning();
        clienteId = newCliente.id;
      }
    }

    // 2. Resolver vehículo
    if (!vehiculoId) {
      const existingVehiculo = await db
        .select()
        .from(vehiculos)
        .where(eq(vehiculos.patente, patente.toUpperCase()))
        .limit(1);

      if (existingVehiculo.length > 0) {
        vehiculoId = existingVehiculo[0].id;
        // 3. Si el vehículo tiene cliente distinto, actualizar
        if (existingVehiculo[0].cliente_id !== clienteId) {
          await db
            .update(vehiculos)
            .set({
              cliente_id: clienteId,
              kilometraje_actual: Number(kilometraje),
              vin: vin || null,
              revision_tecnica_url: revision_tecnica_url || null,
              revision_tecnica_vencimiento: revision_tecnica_vencimiento || null,
              permiso_circulacion_url: permiso_circulacion_url || null,
              permiso_circulacion_vencimiento: permiso_circulacion_vencimiento || null,
            })
            .where(eq(vehiculos.id, vehiculoId));
        } else {
          // Actualizar kilometraje si es mayor + documentos
          const updateSet: Record<string, unknown> = {
            vin: vin || null,
            revision_tecnica_url: revision_tecnica_url || null,
            revision_tecnica_vencimiento: revision_tecnica_vencimiento || null,
            permiso_circulacion_url: permiso_circulacion_url || null,
            permiso_circulacion_vencimiento: permiso_circulacion_vencimiento || null,
          };
          if (Number(kilometraje) > existingVehiculo[0].kilometraje_actual) {
            updateSet.kilometraje_actual = Number(kilometraje);
          }
          await db
            .update(vehiculos)
            .set(updateSet)
            .where(eq(vehiculos.id, vehiculoId));
        }
      } else {
        // Crear nuevo vehículo
        const [newVehiculo] = await db
          .insert(vehiculos)
          .values({
            patente: patente.toUpperCase(),
            marca,
            modelo,
            anio: Number(anio),
            vin: vin || null,
            kilometraje_actual: Number(kilometraje),
            cliente_id: clienteId,
            revision_tecnica_url: revision_tecnica_url || null,
            revision_tecnica_vencimiento: revision_tecnica_vencimiento || null,
            permiso_circulacion_url: permiso_circulacion_url || null,
            permiso_circulacion_vencimiento: permiso_circulacion_vencimiento || null,
          })
          .returning();
        vehiculoId = newVehiculo.id;
      }
    } else {
      // vehiculoId vino pre-resuelto desde el form (vehículo existente seleccionado).
      // Igual actualizamos cliente y datos del vehículo, que es el caso "cambiar cliente".
      await db
        .update(vehiculos)
        .set({
          cliente_id: clienteId,
          kilometraje_actual: Number(kilometraje),
          vin: vin || null,
          revision_tecnica_url: revision_tecnica_url || null,
          revision_tecnica_vencimiento: revision_tecnica_vencimiento || null,
          permiso_circulacion_url: permiso_circulacion_url || null,
          permiso_circulacion_vencimiento: permiso_circulacion_vencimiento || null,
        })
        .where(eq(vehiculos.id, vehiculoId));
    }

    // 4. Crear recepción
    const fotosArray = Array.isArray(fotos_urls) ? fotos_urls : [];
    const estadoInicial = (cotizacion_id || ot_id) ? 'con_ot_activa' : 'en_diagnostico';
    const [recepcion] = await db
      .insert(recepciones)
      .values({
        vehiculo_id: vehiculoId,
        cliente_id: clienteId,
        fecha_hora_ingreso: new Date().toISOString(),
        kilometraje: Number(kilometraje),
        nivel_bencina: nivel_bencina || null,
        foto_tablero_url: foto_tablero_url || null,
        fotos_urls: JSON.stringify(fotosArray),
        mecanico_id: mecanico_id ? Number(mecanico_id) : null,
        puesto_id: puesto_id ? Number(puesto_id) : null,
        motivo_ingreso: motivo_ingreso || null,
        km_proxima_mantencion: km_proxima_mantencion ? Number(km_proxima_mantencion) : null,
        proxima_mantencion_nota: proxima_mantencion_nota || null,
        estado: estadoInicial,
      })
      .returning();

    // 5. Si se vincula a una cotización existente, actualizar su recepcion_id
    if (cotizacion_id) {
      await db
        .update(cotizaciones)
        .set({ recepcion_id: recepcion.id })
        .where(eq(cotizaciones.id, Number(cotizacion_id)));
    }

    // 6. Si se vincula a una OT programada, actualizar la OT y su cotización
    if (ot_id) {
      await db
        .update(ordenes_trabajo)
        .set({ recepcion_id: recepcion.id })
        .where(eq(ordenes_trabajo.id, Number(ot_id)));
      // También actualizar la cotización asociada a la OT
      const otData = await db
        .select({ cotizacion_id: ordenes_trabajo.cotizacion_id })
        .from(ordenes_trabajo)
        .where(eq(ordenes_trabajo.id, Number(ot_id)))
        .limit(1);
      if (otData[0]) {
        await db
          .update(cotizaciones)
          .set({ recepcion_id: recepcion.id })
          .where(eq(cotizaciones.id, otData[0].cotizacion_id));
      }
    }

    return NextResponse.json(recepcion, { status: 201 });
  } catch (error) {
    console.error('POST /api/recepciones error:', error);
    return NextResponse.json({ error: 'Error al crear recepción' }, { status: 500 });
  }
}
