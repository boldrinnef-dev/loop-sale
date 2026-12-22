'use client';

import { useMemo, useState } from 'react';
import { GODOWN, OPEN_DAYS, VISIT_SLOTS, hoursLine } from '@/lib/godown';

type Props = {
  whatsappNumber: string;
  /** Set when the visitor came from a unit page, so sales knows what to keep aside. */
  unitCode?: string;
  unitTitle?: string;
};

type Day = { key: string; day: string; date: string; long: string; isToday: boolean };

/**
 * Pick a day and a one-hour slot, then hand off to WhatsApp. Nothing is stored
 * on the site: customer phone numbers do not belong in a public dataset.
 */
export default function VisitForm({ whatsappNumber, unitCode, unitTitle }: Props) {
  const days = useMemo(() => nextOpenDays(6), []);
  const [dayIndex, setDayIndex] = useState(0);
  const [slotStart, setSlotStart] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);

  const day = days[dayIndex];
  const nowHour = istNow().getUTCHours();
  // A slot today is offered only if it starts at least an hour from now.
  const slots = VISIT_SLOTS.filter((s) => !day?.isToday || s.start > nowHour);

  const ready =
    name.trim().length > 1 &&
    phone.replace(/\D/g, '').length >= 10 &&
    slotStart !== null &&
    slots.some((s) => s.start === slotStart);

  function chooseDay(i: number) {
    setDayIndex(i);
    setSlotStart(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!ready || !day) return;
    const slot = VISIT_SLOTS.find((s) => s.start === slotStart)!;

    const lines = [
      'Hi Nestloop, I would like to visit the godown to see a unit.',
      '',
      `Day: ${day.long}`,
      `Time: ${slot.label}`
    ];
    if (unitCode) lines.push(`Unit: ${unitTitle ? `${unitTitle}, ` : ''}${unitCode}`);
    lines.push('', `Name: ${name.trim()}`, `Phone: ${phone.trim()}`);

    window.open(
      `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener'
    );
  }

  return (
    <form className="booking" onSubmit={submit} noValidate>
      {unitCode ? (
        <p className="field-help">
          We will keep <strong>{unitTitle || unitCode}</strong> ready to switch on for you.
          Units are sold one at a time, so it can still be booked by someone else
          before your visit.
        </p>
      ) : null}

      <div className="field">
        <span className="field-label">Day</span>
        <div className="slots slots-wrap">
          {days.map((d, i) => (
            <button
              key={d.key}
              type="button"
              className="slot"
              aria-pressed={dayIndex === i}
              onClick={() => chooseDay(i)}
            >
              <span className="slot-day">{d.isToday ? 'Today' : d.day}</span>
              <span className="slot-date">{d.date}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Time</span>
        {slots.length ? (
          <div className="time-grid">
            {slots.map((s) => (
              <button
                key={s.start}
                type="button"
                className="time-slot"
                aria-pressed={slotStart === s.start}
                onClick={() => setSlotStart(s.start)}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="field-note bad">No slots left today. Pick another day.</p>
        )}
        {touched && slotStart === null && slots.length ? (
          <p className="field-note bad">Pick a time</p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="v-name">Your name</label>
        <input id="v-name" value={name} onChange={(e) => setName(e.target.value)} />
        {touched && name.trim().length < 2 ? (
          <p className="field-note bad">Tell us your name</p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="v-phone">WhatsApp number</label>
        <input
          id="v-phone"
          type="tel"
          placeholder="+91"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        {touched && phone.replace(/\D/g, '').length < 10 ? (
          <p className="field-note bad">A 10 digit number, so we can confirm the visit</p>
        ) : null}
      </div>

      <button className="btn btn-block" type="submit">
        Request this visit on WhatsApp
      </button>
      <p className="field-help">
        {GODOWN.area}. Open {hoursLine()}. We confirm every visit on WhatsApp.
      </p>
    </form>
  );
}

/** Current time shifted to India time, read with the getUTC* methods. */
function istNow(): Date {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000);
}

function nextOpenDays(count: number): Day[] {
  const out: Day[] = [];
  const now = istNow();
  const lastSlotStart = VISIT_SLOTS[VISIT_SLOTS.length - 1].start;
  for (let offset = 0; out.length < count && offset < 14; offset++) {
    const d = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    if (!OPEN_DAYS.includes(d.getUTCDay())) continue;
    const isToday = offset === 0;
    if (isToday && now.getUTCHours() >= lastSlotStart) continue;
    out.push({
      key: d.toISOString().slice(0, 10),
      day: d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
      date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
      long: d.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC'
      }),
      isToday
    });
  }
  return out;
}
