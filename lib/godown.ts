// The Eroor godown: where delivery distances are measured from and where
// customers come to see a unit running before they book.

export const GODOWN = {
  name: 'Nestloop godown, Eroor',
  area: 'Eroor, Vyttila, Kochi',
  /** Opens Google Maps with directions. The exact pin Boldrin shared. */
  mapsLink: 'https://maps.app.goo.gl/gjPTaXk4DCRUg5X86',
  /**
   * Coordinates for the embedded map. Leave null and the page shows a
   * directions card instead of a map, so a wrong pin is never drawn.
   */
  lat: null as number | null,
  lng: null as number | null
};

/** Visits run Monday to Saturday, 10 AM to 5 PM. Sunday is closed. */
export const OPEN_DAYS = [1, 2, 3, 4, 5, 6]; // 0 is Sunday
export const OPEN_HOUR = 10;
export const CLOSE_HOUR = 17;

/** One-hour visit slots: 10 to 11 through 4 to 5. */
export const VISIT_SLOTS: { start: number; label: string }[] = Array.from(
  { length: CLOSE_HOUR - OPEN_HOUR },
  (_, i) => {
    const start = OPEN_HOUR + i;
    return { start, label: `${hour(start)} to ${hour(start + 1)}` };
  }
);

function hour(h: number): string {
  const suffix = h >= 12 ? 'PM' : 'AM';
  const twelve = h > 12 ? h - 12 : h;
  return `${twelve} ${suffix}`;
}

export function mapEmbedUrl(): string | null {
  if (GODOWN.lat === null || GODOWN.lng === null) return null;
  return `https://maps.google.com/maps?q=${GODOWN.lat},${GODOWN.lng}&z=16&output=embed`;
}

export function hoursLine(): string {
  return 'Monday to Saturday, 10 AM to 5 PM';
}
