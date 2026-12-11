"use client";

import { useState } from "react";
import Image, { StaticImageData } from "next/image";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";

interface ImageScrollerProps {
    images: string[] | StaticImageData[];
    alt: string;
}

export function ImageScroller({ images, alt }: ImageScrollerProps) {
    const [index, setIndex] = useState(0);

    if (!images || images.length === 0) {
        return (
            <div className="flex h-96 w-full items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
                No images available
            </div>
        );
    }

    const hasMultiple = images.length > 1;
    const image = images[index];

    return (
        <div className="flex w-full max-w-xl flex-col items-center gap-3">
            {/* IMAGE CONTAINER */}
            <div className="relative h-96 w-full overflow-hidden rounded-lg border border-border bg-card shadow-lg">
                <Image
                    unoptimized={typeof image === "string" && image.includes("/storage/v1/object/sign/catalog-images/")}
                    src={image ? image : ""}
                    alt={alt}
                    fill
                    sizes="(max-width: 623px) calc(100vw - 48px), 576px"
                    className="object-contain"
                    priority={index === 0}
                />

                {hasMultiple && (
                    <>
                        <button
                            type="button"
                            onClick={() => setIndex((i) => (i === 0 ? images.length - 1 : i - 1))}
                            className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full border border-border bg-background/90 p-2 shadow backdrop-blur-sm transition-colors hover:bg-background"
                            aria-label="Previous image"
                        >
                            <ChevronLeftIcon className="h-5 w-5 text-foreground" />
                        </button>

                        <button
                            type="button"
                            onClick={() => setIndex((i) => (i === images.length - 1 ? 0 : i + 1))}
                            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full border border-border bg-background/90 p-2 shadow backdrop-blur-sm transition-colors hover:bg-background"
                            aria-label="Next image"
                        >
                            <ChevronRightIcon className="h-5 w-5 text-foreground" />
                        </button>
                    </>
                )}
            </div>

            {/* PAGINATION DOTS */}
            {hasMultiple && (
                <div className="flex items-center justify-center gap-2">
                    {images.map((_, i) => (
                        <button
                            key={i}
                            onClick={() => setIndex(i)}
                            aria-label={`Go to image ${i + 1}`}
                            className={`h-2.5 w-2.5 rounded-full transition ${
                                i === index ? "scale-110 bg-primary" : "bg-border hover:bg-muted-foreground"
                            }`}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
