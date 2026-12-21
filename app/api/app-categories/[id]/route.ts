// app/api/app-categories/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';
import { cleanLabel, LABEL_ERROR } from '@/lib/app-categories';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');
    const appCategory = await db.collection('appCategories').findOne({ _id: new ObjectId(params.id) });
    if (!appCategory) return NextResponse.json({ error: 'App category not found' }, { status: 404 });
    return NextResponse.json({ appCategory });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch app category' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requirePermission('categories:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    if (!ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    const body = await request.json();
    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    const existing = await db.collection('appCategories').findOne({ _id: new ObjectId(params.id) });
    if (!existing) return NextResponse.json({ error: 'App category not found' }, { status: 404 });
    if (!auth.isSuperAdmin && existing.branchId.toString() !== auth.branchId.toString()) {
      return NextResponse.json({ error: 'Not authorized to edit this app category' }, { status: 403 });
    }

    // Whitelist: only these five things can ever be set.
    const update: any = { updatedAt: new Date() };

    if ('label' in body) {
      const label = cleanLabel(body.label);
      if (!label) return NextResponse.json({ error: LABEL_ERROR }, { status: 400 });
      update.label = label;
    }
    if ('image' in body) {
      const image = typeof body.image === 'string' ? body.image.trim() : '';
      if (!/^https?:\/\//i.test(image)) return NextResponse.json({ error: 'A square image is required' }, { status: 400 });
      update.image = image;
    }
    if ('categoryId' in body) {
      if (body.categoryId) {
        if (!ObjectId.isValid(body.categoryId)) return NextResponse.json({ error: 'Invalid linked category' }, { status: 400 });
        const cat = await db.collection('categories').findOne({ _id: new ObjectId(body.categoryId), branchId: existing.branchId });
        if (!cat) return NextResponse.json({ error: 'Linked category not found in this branch' }, { status: 400 });
        update.categoryId = cat._id;
      } else {
        update.categoryId = null;
      }
    }
    if ('order'  in body) update.order  = Number.isFinite(Number(body.order)) ? Number(body.order) : 0;
    if ('active' in body) update.active = Boolean(body.active);

    await db.collection('appCategories').updateOne({ _id: new ObjectId(params.id) }, { $set: update });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update app category:', error);
    return NextResponse.json({ error: 'Failed to update app category' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requirePermission('categories:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    if (!ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    const existing = await db.collection('appCategories').findOne({ _id: new ObjectId(params.id) });
    if (!existing) return NextResponse.json({ error: 'App category not found' }, { status: 404 });
    if (!auth.isSuperAdmin && existing.branchId.toString() !== auth.branchId.toString()) {
      return NextResponse.json({ error: 'Not authorized to delete this app category' }, { status: 403 });
    }

    await db.collection('appCategories').deleteOne({ _id: new ObjectId(params.id) });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete app category:', error);
    return NextResponse.json({ error: 'Failed to delete app category' }, { status: 500 });
  }
}