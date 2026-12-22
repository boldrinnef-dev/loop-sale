'use client';

import { useMemo, useState } from 'react';
import {
  GODOWN,
  LOOKING_FOR,
  OPEN_DAYS,
  VISIT_HOURS,
  VISIT_SLOTS,
  hourLabel,
  hoursLine,
  type VisitSlot
} from '@/lib/godown';

type Props = {
  whatsappNumber: string;
  /** Set when the visitor came from a unit page, so sales knows what to keep aside. */
  unitCode?: string;
  unitTitle?: string;
};

type Day = { key: string; day: string; date: string; long: string; isToday: boolean };

/**
 * Pick a day, an hour and a 15-minute slot, say what you are after, then hand
 * off to WhatsApp. Nothing is stored on the site: customer phone numbers do
 * not belong in a public dataset.
 */
export default function VisitForm({ whatsappNumber, unitCode, unitTitle }: Props) {
  const days = useMemo(() => nextOpenDays(6), []);
  const [dayIndex, setDayIndex] = useState(0);
  const [hour, setHour] = useState<number | null>(null);
  const [slot, setSlot] = useState<VisitSlot | null>(null);
  const [wants, setWants] = useState<string[]>([]);
  const [details, setDetails] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);

  const day = days[dayIndex];
  // Today, offer only slots that start at least 30 minutes from now.
  const open = VISIT_SLOTS.filter((s) => !day?.isToday || minutesOf(s) >= nowMinutes() + 30);
  const hours = VISIT_HOURS.filter((h) => open.some((s) => s.hour === h));
  const quarters = open.filter((s) => s.hour === hour);

  const lookingFor = unitCode ? true : wants.length > 0 || details.trim().length > 2;
  const ready =
    name.trim().length > 1 &&
    phone.replace(/\D/g, '').length >= 10 &&
    slot !== null &&
    open.includes(slot) &&
    lookingFor;

  function chooseDay(i: number) {
    setDayIndex(i);
    setHour(null);
    setSlot(null);
  }

  function chooseHour(h: number) {
    setHour(h);
    setSlot(null);
  }

  function toggle(item: string) {
    setWants((w) => (w.includes(item) ? w.filter((x) => x !== item) : [...w, item]));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!ready || !day || !slot) return;

    const lines = [
      'Hi Nestloop, I would like to visit the godown.',
      '',
      `Day: ${day.long}`,
      `Time: ${slot.range}`
    ];
    if (unitCode) lines.push(`Unit: ${unitTitle ? `${unitTitle}, ` : ''}${unitCode}`);
    if (wants.length) lines.push(`Looking for: ${wants.join(', ')}`);
    if (details.trim()) lines.push(`Details: ${details.trim()}`);
    lines.push('', `Name: ${name.trim()}`, `Phone: ${phone.trim()}`);

    // Save the request first, without waiting: if the sheet is slow or down,
    // the customer still gets to WhatsApp.
    try {
      fetch('/api/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          day: day.long,
          time: slot.range,
          unitCode: unitCode ?? '',
          lookingFor: wants.join(', '),
          details: details.trim()
        })
      }).catch(() => {});
    } catch {
      /* never block the handoff */
    }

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
          Units are sold one at a time, so it can still be booked by someone else before
          your visit.
        </p>
      ) : null}

      <div className="field">
        <span className="field-label">What are you looking for?</span>
        <div className="pick-chips">
          {LOOKING_FOR.map((item) => (
            <button
              key={item}
              type="button"
              className="pick-chip"
              aria-pressed={wants.includes(item)}
              onClick={() => toggle(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <input
          aria-label="Anything specific"
          placeholder="Anything specific? e.g. 190 L single door, under Rs 8,000"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        {touched && !lookingFor ? (
          <p className="field-note bad">Pick one, so we can have the right units ready</p>
        ) : null}
      </div>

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
        {hours.length ? (
          <>
            <div className="hour-row">
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  className="time-slot"
                  aria-pressed={hour === h}
                  onClick={() => chooseHour(h)}
                >
                  {hourLabel(h)}
                </button>
              ))}
            </div>
            {hour !== null ? (
              <div className="quarter-row">
                {quarters.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className="time-slot"
                    aria-pressed={slot === s}
                    onClick={() => setSlot(s)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="field-help">Pick an hour, then a 15-minute slot.</p>
            )}
          </>
        ) : (
          <p className="field-note bad">No slots left today. Pick another day.</p>
        )}
        {touched && slot === null && hours.length ? (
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

function minutesOf(s: VisitSlot): number {
  return s.hour * 60 + s.minute;
}

/** Minutes since midnight, India time. */
function nowMinutes(): number {
  const ist = istNow();
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

/** Current time shifted to India time, read with the getUTC* methods. */
function istNow(): Date {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000);
}

function nextOpenDays(count: number): Day[] {
  const out: Day[] = [];
  const now = istNow();
  const last = VISIT_SLOTS[VISIT_SLOTS.length - 1];
  const lastStart = last.hour * 60 + last.minute;
  for (let offset = 0; out.length < count && offset < 14; offset++) {
    const d = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    if (!OPEN_DAYS.includes(d.getUTCDay())) continue;
    const isToday = offset === 0;
    if (isToday && nowMinutes() + 30 > lastStart) continue;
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
