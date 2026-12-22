'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { nextCode, saveUnit, type UnitInput } from '@/app/admin/actions';
import type { Role } from '@/lib/admin/session';
import type { AdminUnit } from '@/lib/admin/units';
import { CATEGORIES } from '@/lib/units';

type Photo = { key: string; ref: string | null; preview: string; error?: string };

type Props = {
  role: Role;
  unit?: AdminUnit;
  suggestedCode?: string;
  previews?: Record<string, string>;
};

const MAX_PHOTOS = 10;

export default function UnitForm({ role, unit, suggestedCode, previews = {} }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState(unit?.category ?? 'refrigerator');
  const [code, setCode] = useState(unit?.productCode ?? suggestedCode ?? '');
  const [codeTouched, setCodeTouched] = useState(Boolean(unit));
  const [title, setTitle] = useState(unit?.title ?? '');
  const [brand, setBrand] = useState(unit?.brand ?? '');
  const [model, setModel] = useState(unit?.model ?? '');
  const [capacity, setCapacity] = useState(unit?.capacity ?? '');
  const [age, setAge] = useState(unit?.approxAgeYears?.toString() ?? '');
  const [grade, setGrade] = useState<'A' | 'B'>(unit?.grade ?? 'B');
  const [note, setNote] = useState(unit?.conditionNote ?? '');
  const [price, setPrice] = useState(unit?.salePrice?.toString() ?? '');
  const [strike, setStrike] = useState(unit?.strikePrice?.toString() ?? '');
  const [warranty, setWarranty] = useState(unit?.warrantyEligible ?? true);

  const [photos, setPhotos] = useState<Photo[]>(
    (unit?.images ?? []).map((img) => ({ key: img.key, ref: img.ref, preview: previews[img.ref] ?? '' }))
  );
  const [defect, setDefect] = useState<Photo | null>(
    unit?.defectImage
      ? { key: 'defect', ref: unit.defectImage, preview: previews[unit.defectImage] ?? '' }
      : null
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const defectInput = useRef<HTMLInputElement>(null);

  const locked = Boolean(unit && unit.status !== 'draft' && role !== 'admin');
  const uploading = photos.some((p) => !p.ref && !p.error) || Boolean(defect && !defect.ref && !defect.error);

  async function changeCategory(value: string) {
    setCategory(value);
    // Suggest the next free code for the new category, unless they typed one.
    if (!codeTouched) {
      try {
        setCode(await nextCode(value));
      } catch {
        /* keep what is there */
      }
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - photos.length;
    for (const file of Array.from(files).slice(0, room)) {
      const key = Math.random().toString(36).slice(2, 10);
      const preview = URL.createObjectURL(file);
      setPhotos((p) => [...p, { key, ref: null, preview }]);
      const result = await upload(file);
      setPhotos((p) =>
        p.map((x) => (x.key === key ? { ...x, ref: result.ref, error: result.error } : x))
      );
    }
    if (fileInput.current) fileInput.current.value = '';
  }

  async function addDefect(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setDefect({ key: 'defect', ref: null, preview });
    const result = await upload(file);
    setDefect({ key: 'defect', ref: result.ref, preview, error: result.error });
    if (defectInput.current) defectInput.current.value = '';
  }

  function move(i: number, dir: -1 | 1) {
    setPhotos((p) => {
      const j = i + dir;
      if (j < 0 || j >= p.length) return p;
      const next = [...p];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function submit(status: 'draft' | 'available') {
    setError(null);
    const input: UnitInput = {
      id: unit?._id,
      productCode: code,
      title,
      category,
      brand,
      model,
      capacity,
      approxAgeYears: age ? Number(age) : null,
      grade,
      conditionNote: note,
      salePrice: price ? Number(price) : null,
      strikePrice: strike ? Number(strike) : null,
      advanceAmount: unit?.advanceAmount ?? 1000,
      warrantyEligible: warranty,
      images: photos.filter((p) => p.ref).map((p) => ({ key: p.key, ref: p.ref! })),
      defectImage: defect?.ref ?? null,
      status
    };
    start(async () => {
      let res;
      try {
        res = await saveUnit(input);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(
          /Server Action/i.test(msg)
            ? 'The site was updated while this page was open. Reload the page and save again; your photos are already uploaded.'
            : `Could not save. ${msg.slice(0, 160)}`
        );
        return;
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push('/admin?tab=' + (status === 'available' ? 'live' : 'draft'));
      router.refresh();
    });
  }

  const taken = unit && ['reserved', 'sold', 'withdrawn'].includes(unit.status ?? '');

  return (
    <form className="admin-form" onSubmit={(e) => e.preventDefault()}>
      <section className="admin-section">
        <h2>Photos</h2>
        <p className="field-help">
          At least 3: front, inside, model plate. The first photo is the one shown in the
          catalogue. Use the arrows to reorder.
        </p>
        <div className="photo-grid">
          {photos.map((p, i) => (
            <div key={p.key} className={`photo-tile${p.error ? ' has-error' : ''}`}>
              {p.preview ? <img src={p.preview} alt="" /> : <span>Photo</span>}
              {!p.ref && !p.error ? <span className="photo-state">Uploading…</span> : null}
              {p.error ? <span className="photo-state">Failed</span> : null}
              {i === 0 ? <span className="photo-first">Cover</span> : null}
              <div className="photo-tools">
                <button type="button" onClick={() => move(i, -1)} aria-label="Move left">
                  ←
                </button>
                <button type="button" onClick={() => move(i, 1)} aria-label="Move right">
                  →
                </button>
                <button
                  type="button"
                  onClick={() => setPhotos((x) => x.filter((y) => y.key !== p.key))}
                  aria-label="Remove photo"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <button type="button" className="photo-add" onClick={() => fileInput.current?.click()}>
              + Add photos
            </button>
          ) : null}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => addPhotos(e.target.files)}
        />
      </section>

      <section className="admin-section">
        <h2>The unit</h2>
        <div className="field">
          <label htmlFor="u-cat">Category</label>
          <select id="u-cat" value={category} onChange={(e) => changeCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="u-code">Product code</label>
          <input
            id="u-code"
            className="mono"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setCodeTouched(true);
            }}
            placeholder="NLSLFD012"
          />
          <p className="field-help">Resale codes only (NLSL). The next free number is filled in for you.</p>
        </div>
        <div className="field">
          <label htmlFor="u-title">Display title</label>
          <input
            id="u-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="LG 190 L Single Door Refrigerator"
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="u-brand">Brand</label>
            <input id="u-brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="u-cap">Capacity or size</label>
            <input
              id="u-cap"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="190 L, 6.5 kg"
            />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="u-model">Model (from the plate)</label>
            <input id="u-model" value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="u-age">Age in years (rough)</label>
            <input
              id="u-age"
              inputMode="numeric"
              value={age}
              onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))}
            />
          </div>
        </div>
      </section>

      <section className="admin-section">
        <h2>Condition</h2>
        <div className="grade-pick">
          {(['A', 'B'] as const).map((g) => (
            <button
              key={g}
              type="button"
              className="time-slot"
              aria-pressed={grade === g}
              onClick={() => setGrade(g)}
            >
              Grade {g}
              <small>{g === 'A' ? 'Works, looks clean' : 'Works, visible wear'}</small>
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="u-note">Condition, in plain words</label>
          <textarea
            id="u-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Small dent on the left door, cools well, new gasket fitted."
          />
          <p className="field-help">Say what the marks are and where. This stops arguments at the door.</p>
        </div>
        <div className="field">
            <span className="field-label">
              Close-up of any marks {grade === 'B' ? '(required for Grade B)' : '(optional for Grade A)'}
            </span>
            <div className="photo-grid">
              {defect ? (
                <div className={`photo-tile${defect.error ? ' has-error' : ''}`}>
                  {defect.preview ? <img src={defect.preview} alt="" /> : <span>Photo</span>}
                  {!defect.ref && !defect.error ? <span className="photo-state">Uploading…</span> : null}
                  {defect.error ? <span className="photo-state">Failed</span> : null}
                  <div className="photo-tools">
                    <button type="button" onClick={() => setDefect(null)} aria-label="Remove">
                      ✕
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="photo-add" onClick={() => defectInput.current?.click()}>
                  + Close-up photo
                </button>
              )}
            </div>
            <input
              ref={defectInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => addDefect(e.target.files)}
            />
          </div>
      </section>

      <section className="admin-section">
        <h2>Price</h2>
        {locked ? (
          <p className="field-help">This unit is on the site, so only an admin can change its price.</p>
        ) : null}
        <div className="field-row">
          <div className="field">
            <label htmlFor="u-price">Sale price (Rs)</label>
            <input
              id="u-price"
              inputMode="numeric"
              value={price}
              disabled={locked}
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
            />
            <p className="field-help">The full price: the Rs 1,000 advance plus the balance.</p>
          </div>
          <div className="field">
            <label htmlFor="u-strike">Price new (Rs, optional)</label>
            <input
              id="u-strike"
              inputMode="numeric"
              value={strike}
              disabled={locked}
              onChange={(e) => setStrike(e.target.value.replace(/\D/g, ''))}
            />
            <p className="field-help">Shown crossed out, so buyers see the saving.</p>
          </div>
        </div>
        <label className="warranty">
          <input type="checkbox" checked={warranty} onChange={(e) => setWarranty(e.target.checked)} />
          <span>
            <strong>Offer the Rs 499 extended warranty</strong>
            <span>Six months, on top of the standard one-month exchange.</span>
          </span>
        </label>
      </section>

      {error ? <p className="field-note bad admin-error">{error}</p> : null}

      <div className="admin-actions">
        {taken ? (
          <button type="button" className="btn" disabled={pending || uploading} onClick={() => submit('draft')}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={pending || uploading}
              onClick={() => submit('draft')}
            >
              {unit?.status === 'available' ? 'Take off sale, keep as draft' : 'Save as draft'}
            </button>
            <button
              type="button"
              className="btn"
              disabled={pending || uploading}
              onClick={() => submit('available')}
            >
              {pending ? 'Saving…' : uploading ? 'Waiting for photos…' : unit?.status === 'available' ? 'Save, keep on sale' : 'Put on sale'}
            </button>
          </>
        )}
      </div>
    </form>
  );
}

/** Shrink to 1600 px on the long side as JPEG, then upload. Phone photos are 3 to 8 MB. */
async function upload(file: File): Promise<{ ref: string | null; error?: string }> {
  try {
    const blob = await shrink(file, 1600, 0.82);
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', 'X-Filename': file.name.replace(/[^\w.-]/g, '_') },
      body: blob
    });
    const json = (await res.json()) as { ref?: string; error?: string };
    if (!res.ok || !json.ref) return { ref: null, error: json.error || 'Upload failed' };
    return { ref: json.ref };
  } catch (e) {
    return { ref: null, error: (e as Error).message };
  }
}

async function shrink(file: File, maxSide: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read photo'))), 'image/jpeg', quality)
  );
}
