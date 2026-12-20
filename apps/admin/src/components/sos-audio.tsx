// SOS audio on the incident panel (responders only). The list shows that clips exist; the sound itself is opened one
// clip at a time by the `evidence` Edge Function, which checks role, district and two-step sign-in, stores the reason
// in the audit log and only then decrypts. Nothing is cached: the object URL is dropped when the clip or panel closes.
import { useEffect, useState } from 'react';
import { ENV } from '../lib/db';
import { loadClips, playClip, type AudioClip } from '../lib/remote';
import { Badge } from './ui';

export function SosAudio({ incidentId }: { incidentId: string }) {
  const [clips, setClips] = useState<AudioClip[] | null>(null);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (ENV === 'demo') return;
    let live = true;
    const load = () => loadClips(incidentId).then((c) => { if (live) { setClips(c); setError(''); } }, (e: Error) => live && setError(e.message));
    void load();
    const iv = setInterval(load, 10_000); // clips arrive every 15 s while the SOS runs
    return () => { live = false; clearInterval(iv); };
  }, [incidentId]);
  useEffect(() => () => { if (open) URL.revokeObjectURL(open.url); }, [open]);
  const play = async (id: string) => {
    setBusy(id); setError('');
    try { setOpen({ id, url: URL.createObjectURL(await playClip(id, reason.trim())) }); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  };
  const ready = reason.trim().length >= 8;
  return (
    <div className="card"><div className="row"><b>SOS audio</b>{clips?.length ? <Badge>{clips.length} clip{clips.length === 1 ? '' : 's'}</Badge> : null}</div>
      {ENV === 'demo' ? <span className="muted">Not available in the demo environment.</span>
        : clips === null && !error ? <span className="muted">Loading…</span>
        : !clips?.length ? <span className="muted">{error || 'No audio received. She may not have switched on audio sharing, or her phone is offline; clips arrive when it reconnects.'}</span>
        : (
          <>
            <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for listening" placeholder="Reason for listening (saved in the audit log)" maxLength={300} />
            <div style={{ maxHeight: 240, overflowY: 'auto', display: 'grid', gap: 6 }}>
              {clips.map((c) => (
                <div key={c.id} className="row">
                  <span>{new Date(c.recordedAt).toLocaleTimeString('en-IN')}</span><span className="muted">{Math.max(1, Math.round(c.size / 1024))} KB</span><span style={{ flex: 1 }} />
                  {open?.id === c.id ? <audio controls autoPlay src={open.url} style={{ height: 34, maxWidth: 260 }} />
                    : <button className="btn soft" disabled={!ready || Boolean(busy)} onClick={() => void play(c.id)}>{busy === c.id ? 'Opening…' : 'Play'}</button>}
                </div>
              ))}
            </div>
            {error ? <span role="alert" style={{ color: 'var(--accent)' }}>{error}</span> : null}
            <span className="muted">Every play is logged with your name and reason. Clips are deleted after 90 days.</span>
          </>
        )}
    </div>
  );
}
