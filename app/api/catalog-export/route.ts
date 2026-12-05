import { NextResponse } from "next/server";
import { productRecords } from "@/features/catalog/data/list/product-list";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
    if (process.env.NODE_ENV !== "development") {
        return new NextResponse(null, { status: 404 });
    }

    const products = productRecords.map((product) => ({
        ...product,
        status: product.status ?? "published",
        images: product.images.map((image) => (typeof image === "string" ? image : image.src)),
    }));

    const countsByStatus: Record<string, number> = {};
    const countsBySpecificationType: Record<string, number> = {};

    for (const product of products) {
        countsByStatus[product.status] = (countsByStatus[product.status] ?? 0) + 1;

        const specificationType = product.details.specifications?.type ?? "none";

        countsBySpecificationType[specificationType] = (countsBySpecificationType[specificationType] ?? 0) + 1;
    }

    return NextResponse.json(
        {
            format: "eckert-catalog",
            version: 1,
            exportedAt: new Date().toISOString(),
            inventory: {
                products: products.length,
                imageReferences: products.reduce((total, product) => total + product.images.length, 0),
                countsByStatus,
                countsBySpecificationType,
            },
            products,
        },
        {
            headers: {
                "Cache-Control": "private, no-store",
                "Content-Disposition": 'attachment; filename="eckert-catalog-export.json"',
            },
        },
    );
}
