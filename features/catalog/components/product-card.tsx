import Image from "next/image";
import Link from "next/link";
import { getProductBrandImage } from "@/features/catalog/helpers/get-product-brand-image";
import { ProductType } from "@/features/catalog/types/product";

interface ProductCardProps {
    product: ProductType;
    imageSizes?: string;
}

const MAX_DESCRIPTION_LENGTH = 100;

export default function ProductCard({
    product,
    imageSizes = "(max-width: 639px) calc(100vw - 48px), (max-width: 1023px) calc(50vw - 36px), (max-width: 1279px) calc((100vw - 96px) / 3), 395px",
}: ProductCardProps) {
    const truncatedDescription =
        product.description.length > MAX_DESCRIPTION_LENGTH
            ? `${product.description.slice(0, MAX_DESCRIPTION_LENGTH)}…`
            : product.description;

    const primaryImage = product.images?.[0];
    const brandLogo = getProductBrandImage(product.brand);
    const logoHeight = product.brand === "dennis" ? 32 : 24;

    return (
        <article className="rounded-card hover:shadow-card-hover flex h-full flex-col overflow-hidden border border-border bg-card text-card-foreground shadow-card transition-shadow duration-200">
            <Link
                href={`/products/${product.id}`}
                prefetch={false}
                className="group flex grow flex-col focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
                aria-label={`View ${product.name}`}
            >
                {primaryImage && (
                    <div className="overflow-hidden bg-muted">
                        <Image
                            width={1000}
                            height={1000}
                            src={primaryImage}
                            alt={product.name}
                            className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            sizes={imageSizes}
                        />
                    </div>
                )}

                <div className="flex grow flex-col p-4">
                    <h3 className="mb-2 text-lg font-semibold text-foreground">{product.name}</h3>

                    <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{truncatedDescription}</p>

                    <div className="mt-auto">
                        <Image
                            width={Math.round((logoHeight * brandLogo.width) / brandLogo.height)}
                            height={logoHeight}
                            className={product.brand === "dennis" ? "h-8 w-auto" : "h-6 w-auto"}
                            alt={product.brand}
                            src={brandLogo}
                        />
                    </div>
                </div>
            </Link>

            <Link
                href={{ pathname: "/contact", query: { product: product.id } }}
                prefetch={false}
                className="flex items-center justify-center bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
                Request a Quote
            </Link>
        </article>
    );
}
