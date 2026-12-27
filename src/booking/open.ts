import type { BookingSettings } from "./schema.ts";

/** Whether a booking section takes bookings, given the live services; if not, it shows only the closed note. */
export const bookingIsOpen = (settings: Pick<BookingSettings, "taking" | "services">): boolean => settings.taking && settings.services.length > 0;
