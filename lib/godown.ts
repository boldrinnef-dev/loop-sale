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

export const SLOT_MINUTES = 15;

export type VisitSlot = { hour: number; minute: number; label: string; range: string };

/** 15-minute visit slots, 10:00 AM to the last one at 4:45 PM. */
export const VISIT_SLOTS: VisitSlot[] = Array.from(
  { length: ((CLOSE_HOUR - OPEN_HOUR) * 60) / SLOT_MINUTES },
  (_, i) => {
    const total = OPEN_HOUR * 60 + i * SLOT_MINUTES;
    const h = Math.floor(total / 60);
    const m = total % 60;
    const end = total + SLOT_MINUTES;
    return {
      hour: h,
      minute: m,
      label: clock(h, m),
      range: `${clock(h, m)} to ${clock(Math.floor(end / 60), end % 60)}`
    };
  }
);

/** The hours that have slots, for the first row of buttons. */
export const VISIT_HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => OPEN_HOUR + i);

export function clock(h: number, m = 0): string {
  const suffix = h >= 12 ? 'PM' : 'AM';
  const twelve = h > 12 ? h - 12 : h;
  return `${twelve}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function hourLabel(h: number): string {
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h > 12 ? h - 12 : h} ${suffix}`;
}

/** What visitors usually come for. Shown as quick picks on the visit form. */
export const LOOKING_FOR = [
  'Refrigerator',
  'Washing machine',
  'Air conditioner',
  'Furniture',
  'Not sure yet'
];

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
