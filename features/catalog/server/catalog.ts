import "server-only";

import type { ProductType } from "@/features/catalog/types/product";
import { allProducts } from "@/features/catalog/data/list/product-list";
import { getCrmCatalogProduct, listCrmCatalogProducts } from "@/features/catalog/server/crm-client";
import { mapCrmCatalogProduct, mapCrmCatalogSummary } from "@/features/catalog/server/crm-product";

export interface CatalogFilters {
    brand?: string;
    category?: string;
    tag?: string;
}

interface ProductCatalog {
    list(filters?: CatalogFilters): Promise<ProductType[]>;
    getById(id: string): Promise<ProductType | null>;
}

function filterProducts(products: ProductType[], filters: CatalogFilters): ProductType[] {
    return products.filter((product) => {
        if (filters.brand && product.brand !== filters.brand) {
            return false;
        }

        if (filters.category && product.mainCategory !== filters.category) {
            return false;
        }

        if (filters.tag && !product.tags.some((tag) => tag === filters.tag)) {
            return false;
        }

        return true;
    });
}

const localCatalog: ProductCatalog = {
    async list(filters = {}) {
        return filterProducts(allProducts, filters);
    },

    async getById(id) {
        return allProducts.find((product) => product.id === id) ?? null;
    },
};

const crmCatalog: ProductCatalog = {
    async list(filters = {}) {
        const items = await listCrmCatalogProducts();
        const products = items.map(mapCrmCatalogSummary);

        return filterProducts(products, filters);
    },

    async getById(id) {
        const item = await getCrmCatalogProduct(id);

        return item ? mapCrmCatalogProduct(item) : null;
    },
};

function getCatalog(): ProductCatalog {
    const source = process.env.CATALOG_SOURCE?.trim() || "local";

    if (source === "local") return localCatalog;
    if (source === "crm") return crmCatalog;

    throw new Error("CATALOG_SOURCE must be local or crm.");
}

export function getCatalogProducts(filters: CatalogFilters = {}) {
    return getCatalog().list(filters);
}

export function getCatalogProductById(id: string) {
    return getCatalog().getById(id);
}
