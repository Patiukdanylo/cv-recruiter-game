import { useEffect, useRef, useState } from 'react';
import { PHOTO_MAX_CHARS } from '@cv/shared';

type Props = { hasPhoto: boolean; onSave: (photo: string | null) => Promise<boolean> };

const OUT_W = 160;
const OUT_H = 200;

/**
 * Opt-in badge photo. The face goes inside an oval guide (no face detection: the oval crop is the "detection").
 * The photo lives only in the game's memory on the server, is never shown on the projector, and is deleted
 * when the game ends.
 */
export function BadgePhoto({ hasPhoto, onSave }: Props) {
  const [mode, setMode] = useState<'idle' | 'camera' | 'review'>('idle');
  const [count, setCount] = useState(0);
  const [shot, setShot] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(() => stop, []);

  const open = async () => {
    setError('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('The camera only works on the https link. Ask your teacher for it, or skip the photo.');
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      setMode('camera');
      requestAnimationFrame(() => {
        if (video.current && stream.current) {
          video.current.srcObject = stream.current;
          void video.current.play().catch(() => {});
        }
      });
    } catch {
      setError('No camera access. You can allow it in the browser settings, or just skip the photo.');
    }
  };

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    // Crop the centre of the frame to the oval's 4:5 box, mirrored like the preview.
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const h = vh * 0.82;
    const w = (h * OUT_W) / OUT_H;
    const sx = (vw - w) / 2;
    const sy = (vh - h) / 2;
    const c = document.createElement('canvas');
    c.width = OUT_W;
    c.height = OUT_H;
    const x = c.getContext('2d')!;
    x.fillStyle = '#E9ECF2';
    x.fillRect(0, 0, OUT_W, OUT_H);
    x.save();
    x.beginPath();
    x.ellipse(OUT_W / 2, OUT_H / 2, OUT_W / 2 - 4, OUT_H / 2 - 4, 0, 0, Math.PI * 2);
    x.clip();
    x.translate(OUT_W, 0);
    x.scale(-1, 1);
    x.drawImage(v, sx, sy, w, h, 0, 0, OUT_W, OUT_H);
    x.restore();
    let q = 0.8;
    let data = c.toDataURL('image/jpeg', q);
    while (data.length > PHOTO_MAX_CHARS && q > 0.3) {
      q -= 0.15;
      data = c.toDataURL('image/jpeg', q);
    }
    setShot(data);
    setMode('review');
    stop();
  };

  const countdown = () => {
    setCount(3);
    let n = 3;
    const id = setInterval(() => {
      n -= 1;
      setCount(n);
      if (n === 0) {
        clearInterval(id);
        capture();
      }
    }, 800);
  };

  const save = async (photo: string | null) => {
    setBusy(true);
    const ok = await onSave(photo);
    setBusy(false);
    if (ok) {
      setMode('idle');
      setShot(null);
    }
  };

  return (
    <section className="flex flex-col gap-2 rounded-[16px] bg-paper p-3.5" aria-label="Badge photo (optional)">
      <div className="label">Badge photo · optional</div>
      <p className="m-0 text-[13px] leading-snug text-muted">
        In the last round a classmate may see your face on a made-up CV. Only in the game's memory, never on the
        projector, deleted when the game ends.
      </p>
      {mode === 'idle' && (
        <div className="flex flex-wrap items-center gap-2">
          {hasPhoto ? (
            <>
              <span className="text-[14px] font-bold text-good">Photo saved</span>
              <button type="button" className="ghost" onClick={() => void open()}>
                Retake
              </button>
              <button type="button" className="ghost" disabled={busy} onClick={() => void save(null)}>
                Delete photo
              </button>
            </>
          ) : (
            <button type="button" className="ghost" onClick={() => void open()} data-testid="photo-open">
              Take a badge photo
            </button>
          )}
        </div>
      )}
      {mode === 'camera' && (
        <div className="flex flex-col items-center gap-2">
          <div className="relative h-[200px] w-[160px] overflow-hidden rounded-[14px] bg-[#0f1626]">
            <video ref={video} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
            <div className="badge-oval pointer-events-none absolute inset-0" aria-hidden="true" />
            {count > 0 && (
              <div className="absolute inset-0 grid place-items-center text-[64px] font-extrabold text-white drop-shadow">
                {count}
              </div>
            )}
          </div>
          <p className="m-0 text-[13px] text-muted">Put your face inside the oval.</p>
          <div className="flex gap-2">
            <button type="button" className="ghost" disabled={count > 0} onClick={countdown}>
              Snap in 3 s
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                stop();
                setMode('idle');
              }}
            >
              Skip
            </button>
          </div>
        </div>
      )}
      {mode === 'review' && shot && (
        <div className="flex flex-col items-center gap-2">
          <img src={shot} alt="Your badge photo" width={OUT_W} height={OUT_H} className="rounded-[14px]" />
          <div className="flex gap-2">
            <button type="button" className="ghost" disabled={busy} onClick={() => void save(shot)}>
              Use this photo
            </button>
            <button type="button" className="ghost" onClick={() => void open()}>
              Retake
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setShot(null);
                setMode('idle');
              }}
            >
              Skip
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
          {error}
        </p>
      )}
    </section>
  );
}
