import { NextResponse } from "next/server";
import { getCatalogProductById } from "@/features/catalog/server/catalog";

export const dynamic = "force-dynamic";

const headers = {
    "Cache-Control": "private, no-store",
};

interface Props {
    params: Promise<{ slug: string }>;
}

export async function GET(_: Request, { params }: Props) {
    const { slug } = await params;

    const product = await getCatalogProductById(slug);

    if (!product) {
        return NextResponse.json({ error: "Product not found" }, { status: 404, headers });
    }

    return NextResponse.json(product, { headers });
}
