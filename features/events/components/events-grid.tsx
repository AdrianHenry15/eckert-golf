"use client";

import Link from "next/link";
import Image from "next/image";
import { CalendarDaysIcon, MapPinIcon } from "@heroicons/react/24/outline";

import { formatEventDateRange } from "@/lib/utils";
import { EquipmentEvent } from "../types";

type EventsGridProps = {
    events: EquipmentEvent[];
    variant: "upcoming" | "past";
};

export default function EventsGrid({ events, variant }: EventsGridProps) {
    const isUpcoming = variant === "upcoming";

    return (
        <div
            className={
                isUpcoming
                    ? "grid grid-cols-1 gap-8 lg:grid-cols-2"
                    : "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
            }
        >
            {events.map((event) => (
                <article
                    key={event.id}
                    className={
                        isUpcoming
                            ? "group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-shadow duration-300 hover:shadow-2xl"
                            : "flex flex-col overflow-hidden rounded-lg border border-border bg-muted"
                    }
                >
                    <div
                        className={
                            isUpcoming ? "relative h-56 w-full overflow-hidden" : "relative h-40 w-full overflow-hidden"
                        }
                    >
                        <Image
                            src={event.image}
                            alt={event.title}
                            fill
                            sizes={
                                isUpcoming
                                    ? "(max-width: 1023px) calc(100vw - 48px), (max-width: 1327px) calc(50vw - 40px), 624px"
                                    : "(max-width: 639px) calc(100vw - 48px), (max-width: 1023px) calc(50vw - 36px), (max-width: 1327px) calc((100vw - 96px) / 3), 411px"
                            }
                            className={
                                isUpcoming
                                    ? "object-cover transition-transform duration-500 group-hover:scale-105"
                                    : "object-cover"
                            }
                        />
                    </div>

                    <div className={isUpcoming ? "flex flex-1 flex-col p-6" : "flex flex-1 flex-col p-4"}>
                        <h3 className={`${isUpcoming ? "text-xl font-semibold" : "font-semibold"} text-foreground`}>
                            {event.title}
                        </h3>

                        <div
                            className={
                                isUpcoming
                                    ? "mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground"
                                    : "mt-1 text-sm text-muted-foreground"
                            }
                        >
                            <span className="flex items-center gap-1">
                                <CalendarDaysIcon className="h-4 w-4" />
                                {formatEventDateRange(event.startDate, event.endDate)}
                            </span>

                            <span className="flex items-center gap-1">
                                <MapPinIcon className="h-4 w-4" />
                                {event.location}
                            </span>
                        </div>

                        <p className={isUpcoming ? "mt-4 text-muted-foreground" : "mt-2 text-sm text-muted-foreground"}>
                            {event.description}
                        </p>

                        <div className={isUpcoming ? "mt-auto pt-6" : "mt-auto pt-3"}>
                            <Link
                                href={event.href}
                                className="inline-flex text-sm font-semibold text-primary transition-colors hover:text-primary/80"
                            >
                                {isUpcoming ? "View Event →" : "Event Website →"}
                            </Link>
                        </div>
                    </div>
                </article>
            ))}
        </div>
    );
}
