// app/api/top-picks/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';

export const dynamic = 'force-dynamic';

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requirePermission('products:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    if (!ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    const body = await request.json();
    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    const existing = await db.collection('topPicks').findOne({ _id: new ObjectId(params.id) });
    if (!existing) return NextResponse.json({ error: 'Top pick not found' }, { status: 404 });
    if (!auth.isSuperAdmin && existing.branchId.toString() !== auth.branchId.toString()) {
      return NextResponse.json({ error: 'Not authorized to edit this top pick' }, { status: 403 });
    }

    // Whitelist: the product itself can't be swapped (delete + add instead).
    const update: any = { updatedAt: new Date() };
    if ('image' in body) {
      const image = typeof body.image === 'string' ? body.image.trim() : '';
      if (!/^https?:\/\//i.test(image)) return NextResponse.json({ error: 'A transparent product image is required' }, { status: 400 });
      update.image = image;
    }
    if ('order'  in body) update.order  = Number.isFinite(Number(body.order)) ? Number(body.order) : 0;
    if ('active' in body) update.active = Boolean(body.active);

    await db.collection('topPicks').updateOne({ _id: new ObjectId(params.id) }, { $set: update });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update top pick:', error);
    return NextResponse.json({ error: 'Failed to update top pick' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requirePermission('products:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    if (!ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    const existing = await db.collection('topPicks').findOne({ _id: new ObjectId(params.id) });
    if (!existing) return NextResponse.json({ error: 'Top pick not found' }, { status: 404 });
    if (!auth.isSuperAdmin && existing.branchId.toString() !== auth.branchId.toString()) {
      return NextResponse.json({ error: 'Not authorized to delete this top pick' }, { status: 403 });
    }

    await db.collection('topPicks').deleteOne({ _id: new ObjectId(params.id) });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete top pick:', error);
    return NextResponse.json({ error: 'Failed to delete top pick' }, { status: 500 });
  }
}