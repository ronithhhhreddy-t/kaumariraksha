// Cab Safety rides (0020). Shown only when she chose to share a ride with the support team, or when the ride is
// linked to an SOS this responder can see. These are details SHE recorded; nothing here tracks a cab or a driver.
// Demo environment: one clearly labelled synthetic row, never real data.
import { useEffect, useState } from 'react';
import { ENV, backendConnected, audit } from '../lib/db';
import { loadRides, ridePhotoUrl, type RideRow } from '../lib/remote';
import { Badge } from '../components/ui';

const DEMO: RideRow[] = [{ id: 'DEMO-RIDE-1', startedAt: '2026-12-20 21:05', plate: 'AP 31 TX 1234', model: 'Swift Dzire', colour: 'white', driver: '', destination: 'RTC Complex', status: 'escalated', incidentId: 'DEMO-INC-7', plateSource: 'ocr_confirmed', ocrConfidence: 0.86, boarding: { lat: 17.7231, lng: 83.3012 }, photoPath: null, shares: [{ label: 'Amma', channel: 'sms', status: 'sent_to_carrier', at: '2026-12-20 21:05' }] }];

export function Rides() {
  const [rows, setRows] = useState<RideRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!backendConnected) { setRows(DEMO); return; }
    loadRides().then(setRows).catch((e) => setErr(String(e?.message ?? e)));
  }, []);
  const photo = async (r: RideRow) => {
    if (!r.photoPath) return;
    try { audit('ride.photo_view', r.id); window.open(await ridePhotoUrl(r.photoPath), '_blank', 'noopener'); } catch (e) { setErr(String((e as Error).message)); }
  };
  return (
    <div className="page">
      <h1>Cab Safety rides</h1>
      <p className="muted">Rides a woman shared with the support team, or that are linked to an SOS you can see. The plate and vehicle are what she recorded (plate read on her phone and confirmed by her). Nothing here tracks the cab or the driver.{ENV === 'demo' ? ' Demo environment: synthetic row.' : ''}</p>
      {err ? <div className="banner bad">{err}</div> : null}
      {rows && !rows.length ? <p className="muted">No shared rides.</p> : null}
      {rows?.length ? (
        <table className="table">
          <thead><tr><th>Started</th><th>Vehicle</th><th>Plate source</th><th>Going to</th><th>Boarded at</th><th>Status</th><th>Sent to</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.startedAt}</td>
                <td><b>{r.plate}</b><div className="muted">{[r.model, r.colour, r.driver && `Driver: ${r.driver}`].filter(Boolean).join(' · ')}</div></td>
                <td>{r.plateSource.replace('_', ' ')}{r.ocrConfidence != null ? ` · ${Math.round(r.ocrConfidence * 100)} %` : ''}</td>
                <td>{r.destination || '—'}</td>
                <td>{r.boarding ? <a href={`https://www.openstreetmap.org/?mlat=${r.boarding.lat}&mlon=${r.boarding.lng}#map=17/${r.boarding.lat}/${r.boarding.lng}`} target="_blank" rel="noopener noreferrer">{r.boarding.lat.toFixed(4)}, {r.boarding.lng.toFixed(4)}</a> : '—'}</td>
                <td><Badge tone={r.status === 'escalated' || r.incidentId ? 'bad' : r.status === 'overdue' ? 'warn' : 'info'}>{r.incidentId ? `SOS ${r.incidentId}` : r.status}</Badge></td>
                <td>{r.shares.length ? r.shares.map((x) => `${x.label}: ${x.status.replace(/_/g, ' ')}`).join(' · ') : '—'}</td>
                <td>{r.photoPath ? <button className="btn small" onClick={() => void photo(r)}>Photo</button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
