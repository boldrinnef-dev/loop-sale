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
  videoUrl?: string | null;
};

type Clip = { ref: string | null; preview: string; state?: string; error?: string };

/** Videos are shrunk on the phone to fit the 4 MB upload limit. */
const MAX_VIDEO_SECONDS = 30;
const VIDEO_BUDGET_BYTES = 3.6 * 1024 * 1024;

const MAX_PHOTOS = 10;

export default function UnitForm({ role, unit, suggestedCode, previews = {}, videoUrl }: Props) {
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
  const [clip, setClip] = useState<Clip | null>(
    unit?.video ? { ref: unit.video, preview: videoUrl ?? '' } : null
  );
  const videoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const defectInput = useRef<HTMLInputElement>(null);

  const locked = Boolean(unit && unit.status !== 'draft' && role !== 'admin');
  const uploading =
    photos.some((p) => !p.ref && !p.error) ||
    Boolean(defect && !defect.ref && !defect.error) ||
    Boolean(clip && !clip.ref && !clip.error);

  async function addVideo(files: FileList | null) {
    const file = files?.[0];
    if (videoInput.current) videoInput.current.value = '';
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setClip({ ref: null, preview, state: 'Checking…' });
    try {
      const duration = await videoDuration(preview);
      if (duration > MAX_VIDEO_SECONDS + 1) {
        setClip({ ref: null, preview, error: `This clip is ${Math.round(duration)} seconds. Keep it under ${MAX_VIDEO_SECONDS}.` });
        return;
      }
      let blob: Blob = file;
      const playable = /^video\/(mp4|webm|quicktime)$/.test(file.type);
      if (!playable || file.size > VIDEO_BUDGET_BYTES) {
        blob = await shrinkVideo(preview, duration, (pct) =>
          setClip({ ref: null, preview, state: `Preparing video… ${pct}%` })
        );
      }
      if (blob.size > 4 * 1024 * 1024) {
        setClip({ ref: null, preview, error: 'Still too large after shrinking. Try a shorter clip.' });
        return;
      }
      setClip({ ref: null, preview, state: 'Uploading…' });
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          'Content-Type': blob.type.split(';')[0] || 'video/mp4',
          'X-Filename': `${code || 'unit'}-video.${blob.type.includes('webm') ? 'webm' : 'mp4'}`
        },
        body: blob
      });
      const json = (await res.json().catch(() => ({}))) as { ref?: string; error?: string };
      if (!res.ok || !json.ref) {
        throw new Error(
          json.error ||
            (res.status === 413
              ? `The video is still too large (${(blob.size / 1048576).toFixed(1)} MB). Try a shorter clip.`
              : `Upload failed (error ${res.status}).`)
        );
      }
      setClip({ ref: json.ref, preview });
    } catch (e) {
      const msg = (e as Error).message || '';
      setClip({
        ref: null,
        preview,
        error: /failed to fetch|network|load failed/i.test(msg)
          ? 'The upload was cut off. Reload the page (the site may have just updated) and add the video again.'
          : msg || 'Could not add this video.'
      });
    }
  }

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
      video: clip?.ref ?? null,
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
        <h2>Video (optional)</h2>
        <p className="field-help">
          Up to {MAX_VIDEO_SECONDS} seconds of the unit running. It is shrunk on your phone before
          upload, so keep this page open until it says done.
        </p>
        {clip ? (
          <div className="video-tile">
            {clip.preview ? <video src={clip.preview} controls playsInline muted /> : null}
            {clip.state && !clip.ref && !clip.error ? <span className="photo-state">{clip.state}</span> : null}
            {clip.error ? <span className="photo-state">Failed</span> : null}
            <div className="photo-tools">
              <button type="button" onClick={() => setClip(null)} aria-label="Remove video">
                ✕ Remove
              </button>
            </div>
          </div>
        ) : (
          <div className="photo-grid">
            <button type="button" className="photo-add" onClick={() => videoInput.current?.click()}>
              + Add video
            </button>
          </div>
        )}
        {clip?.error ? <p className="field-note bad">{clip.error}</p> : null}
        <input
          ref={videoInput}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => addVideo(e.target.files)}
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
            <strong>Offer the extended warranty plans</strong>
            <span>Silver Rs 499 (labour free) and Gold Rs 899 (labour and parts), six months, on top of the included one-month exchange.</span>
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

function videoDuration(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => resolve(v.duration || 0);
    v.onerror = () => reject(new Error('This phone cannot read that video file.'));
    v.src = src;
  });
}

/**
 * Re-encode a clip to about 720p, silent, at a bitrate that fits the upload
 * budget. Plays the video into a canvas and records the canvas, so it takes
 * roughly as long as the clip itself.
 */
async function shrinkVideo(
  src: string,
  duration: number,
  onProgress: (pct: number) => void
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('This browser cannot shrink videos. Use Chrome, or a clip under 3.5 MB.');
  }
  const v = document.createElement('video');
  v.src = src;
  v.muted = true;
  v.playsInline = true;
  await new Promise<void>((resolve, reject) => {
    v.onloadeddata = () => resolve();
    v.onerror = () => reject(new Error('This phone cannot read that video file.'));
  });

  const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((v.videoWidth * scale) / 2) * 2;
  canvas.height = Math.round((v.videoHeight * scale) / 2) * 2;
  const ctx = canvas.getContext('2d')!;
  const stream = canvas.captureStream(24);

  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) =>
    MediaRecorder.isTypeSupported(t)
  );
  if (!mime) throw new Error('This browser cannot shrink videos. Use Chrome.');
  const bitrate = Math.max(400_000, Math.min(1_400_000, (VIDEO_BUDGET_BYTES * 8) / Math.max(duration, 1)));
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }));
  });

  let raf = 0;
  const draw = () => {
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    onProgress(Math.min(99, Math.round((v.currentTime / Math.max(duration, 0.1)) * 100)));
    if (!v.ended && !v.paused) raf = requestAnimationFrame(draw);
  };

  recorder.start(1000);
  await v.play();
  draw();
  await new Promise<void>((resolve) => {
    v.onended = () => resolve();
  });
  cancelAnimationFrame(raf);
  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  onProgress(100);
  return done;
}
