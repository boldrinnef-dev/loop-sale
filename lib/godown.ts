// The Eroor godown: where delivery distances are measured from and where
// customers come to see a unit running before they book.

export const GODOWN = {
  name: 'Nestloop godown, Eroor',
  area: '315D, Eroor North, Eroor, Kochi 682306',
  /** The Google Maps listing name, used to place the embedded map. */
  mapsQuery: 'Nestloop Godown - Home Essentials (Refurbished), 315D Eroor North, Eroor, Kochi 682306',
  /** Opens Google Maps with directions. The exact pin Boldrin shared. */
  mapsLink: 'https://maps.app.goo.gl/gjPTaXk4DCRUg5X86',
  /** Optional exact coordinates for the embedded map. */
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

/** Coordinates when set, otherwise the Google listing by name and address. */
export function mapEmbedUrl(): string {
  const q =
    GODOWN.lat !== null && GODOWN.lng !== null
      ? `${GODOWN.lat},${GODOWN.lng}`
      : encodeURIComponent(GODOWN.mapsQuery);
  return `https://maps.google.com/maps?q=${q}&z=16&output=embed`;
}

export function hoursLine(): string {
  return 'Monday to Saturday, 10 AM to 5 PM';
}
