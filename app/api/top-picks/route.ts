// app/api/top-picks/route.ts
//
// "Top picks for you" on the mobile app's home screen: the gradient product cards.
// Independent of the products' "Featured" flag. Each pick = a product + a TRANSPARENT product photo
// (cut-out) made for the coloured cards. Max 15 per branch.
//
//   GET  /api/top-picks?branchId=...   public -> { topPicks: [{ _id, image, order, product }] }
//                                               active picks only, whose product is currently sellable
//   GET  /api/top-picks?all=true       admin  -> every pick for your branch, with a product summary
//   POST /api/top-picks                admin  -> { productId, image, active? }
//
// Permissions: products:read / products:write.

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';
import { MAX_TOP_PICKS } from '@/lib/top-picks';

export const dynamic = 'force-dynamic';

// Same storefront visibility rule as /api/products: stock above the low-stock threshold,
// or at least one active variant above it.
const SELLABLE = {
  $or: [
    { $gt: ['$stockLevel', { $ifNull: ['$lowStockThreshold', 0] }] },
    {
      $gt: [
        {
          $size: {
            $filter: {
              input: { $ifNull: ['$variants', []] },
              as: 'v',
              cond: {
                $and: [
                  { $eq: ['$$v.active', true] },
                  { $gt: ['$$v.stockLevel', { $ifNull: ['$lowStockThreshold', 0] }] },
                ],
              },
            },
          },
        },
        0,
      ],
    },
  ],
};

export async function GET(request: NextRequest) {
  try {
    const sp       = request.nextUrl.searchParams;
    const all      = sp.get('all');
    const branchId = sp.get('branchId');

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    if (all === 'true') {
      const auth = await requirePermission('products:read');
      if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
      if (!auth.branchId) return NextResponse.json({ error: 'Super admins must act within a branch' }, { status: 400 });

      const picks = await db.collection('topPicks')
        .find({ branchId: new ObjectId(auth.branchId.toString()) })
        .sort({ order: 1, createdAt: 1 }).toArray();

      const ids = picks.map((p: any) => new ObjectId(p.productId.toString()));
      const products = ids.length
        ? await db.collection('products').find(
            { _id: { $in: ids } },
            { projection: { name: 1, sku: 1, images: 1, price: 1, stockLevel: 1, active: 1, hasVariants: 1 } },
          ).toArray()
        : [];
      const byId = new Map(products.map((p: any) => [p._id.toString(), p]));

      return NextResponse.json({
        topPicks: picks.map((p: any) => ({ ...p, product: byId.get(p.productId.toString()) ?? null })),
        max: MAX_TOP_PICKS,
      });
    }

    if (!branchId || !ObjectId.isValid(branchId)) {
      return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
    }
    const branchOid = new ObjectId(branchId);

    const picks = await db.collection('topPicks')
      .find({ branchId: branchOid, active: true })
      .sort({ order: 1, createdAt: 1 }).limit(MAX_TOP_PICKS).toArray();

    const ids = picks.map((p: any) => new ObjectId(p.productId.toString()));
    const products = ids.length
      ? await db.collection('products').find({
          _id: { $in: ids },
          branchId: branchOid,
          active: true,
          isLinkedVariant: { $ne: true },
          $expr: SELLABLE,
        }).toArray()
      : [];
    const byId = new Map(products.map((p: any) => [p._id.toString(), p]));

    // Keep the dashboard order; silently skip picks whose product is out of stock / hidden / deleted.
    const topPicks = picks
      .map((p: any) => ({ _id: p._id, image: p.image, order: p.order, product: byId.get(p.productId.toString()) ?? null }))
      .filter((p: any) => p.product);

    return NextResponse.json({ topPicks });
  } catch (error) {
    console.error('Failed to fetch top picks:', error);
    return NextResponse.json({ error: 'Failed to fetch top picks' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requirePermission('products:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Super admins cannot create top picks directly. Please assign to a branch.' }, { status: 403 });
  }

  try {
    const body = await request.json();

    if (!body.productId || !ObjectId.isValid(body.productId)) {
      return NextResponse.json({ error: 'A valid productId is required' }, { status: 400 });
    }
    const image = typeof body.image === 'string' ? body.image.trim() : '';
    if (!/^https?:\/\//i.test(image)) {
      return NextResponse.json({ error: 'A transparent product image is required' }, { status: 400 });
    }

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    const product = await db.collection('products').findOne({
      _id: new ObjectId(body.productId),
      branchId: auth.branchId,
      isLinkedVariant: { $ne: true },
    });
    if (!product) return NextResponse.json({ error: 'Product not found in your branch' }, { status: 400 });

    const existing = await db.collection('topPicks').find({ branchId: auth.branchId }).project({ productId: 1, order: 1 }).toArray();
    if (existing.length >= MAX_TOP_PICKS) {
      return NextResponse.json({ error: `You can have at most ${MAX_TOP_PICKS} top picks. Remove one first.` }, { status: 400 });
    }
    if (existing.some((p: any) => p.productId.toString() === product._id.toString())) {
      return NextResponse.json({ error: 'This product is already a top pick' }, { status: 400 });
    }

    const order = existing.reduce((m: number, p: any) => Math.max(m, Number(p.order) || 0), 0) + 1;

    const result = await db.collection('topPicks').insertOne({
      productId: product._id,
      image,
      order,
      active: body.active !== undefined ? Boolean(body.active) : true,
      branchId: auth.branchId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return NextResponse.json({ id: result.insertedId }, { status: 201 });
  } catch (error) {
    console.error('Failed to create top pick:', error);
    return NextResponse.json({ error: 'Failed to create top pick' }, { status: 500 });
  }
}