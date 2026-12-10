import { useEffect, useState } from 'react';
import { api } from './api.js';

const places = ['First place', 'Second place', 'Third place'];
const emptySelection = ['', '', ''];

export default function ReferralWinners() {
  const [participants, setParticipants] = useState(null);
  const [published, setPublished] = useState([]);
  const [selection, setSelection] = useState(emptySelection);
  const [pointsId, setPointsId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api('/referrals/leaderboard', { signal: controller.signal })
      .then(({ standings, winnerIds }) => {
        setParticipants(standings);
        setPublished(winnerIds);
        setSelection(winnerIds.length ? winnerIds : emptySelection);
      })
      .catch((error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);

  const save = async (winnerIds) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api('/referrals/results', { method: 'PUT', body: { winnerIds } });
      setPublished(result.winnerIds);
      setSelection(result.winnerIds.length ? result.winnerIds : emptySelection);
      setMessage(result.winnerIds.length ? 'Winners published.' : 'Published results cleared.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const adjustPoints = async (event) => {
    event.preventDefault();
    if (!pointsId || busy) return;
    const adjustment = Number(new FormData(event.currentTarget).get('adjustment'));
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { customer } = await api('/referrals/points', { method: 'PUT', body: { id: pointsId, adjustment } });
      setParticipants((list) => list.map((participant) => participant._id === customer._id ? customer : participant));
      setMessage('Point adjustment saved.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const canPublish = selection.every(Boolean) && new Set(selection).size === places.length;
  const pointsCustomer = participants?.find(({ _id }) => _id === pointsId);

  return (
    <>
      <header className="ph">
        <h1>Referral winners</h1>
        <a href="/ref-dashboard/" target="_blank" rel="noopener">View leaderboard ↗</a>
      </header>
      {error && <p className="err" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!participants && !error && <p role="status">Loading participants…</p>}
      {participants?.length > 0 && (
        <form className="card pad narrow" onSubmit={adjustPoints}>
          <h2>Adjust points</h2>
          <label>
            Participant
            <select disabled={busy} required value={pointsId} onChange={(event) => setPointsId(event.target.value)}>
              <option value="">Select a participant</option>
              {participants.map(({ _id, name, points }) => (
                <option key={_id} value={_id}>{name || 'Participant'} ({points} points, ID ends in {_id.slice(-6)})</option>
              ))}
            </select>
          </label>
          {pointsCustomer && (
            <label>
              Point adjustment
              <input key={pointsId} name="adjustment" type="number" step="1" required disabled={busy}
                defaultValue={pointsCustomer.pointsAdjustment ?? 0} />
              <small className="muted block">
                Added to {pointsCustomer.refCount ?? 0} earned referrals. Use a negative number to subtract points or 0 to reset. The minimum total is 0.
              </small>
            </label>
          )}
          <button className="btn" disabled={!pointsCustomer || busy}>Save adjustment</button>
        </form>
      )}
      {participants && (
        <form className="card pad narrow" onSubmit={(event) => { event.preventDefault(); if (canPublish && !busy) void save(selection); }}>
          <p>Choose three participants. Publishing places them at the top of the leaderboard as official winners and keeps their referral points visible.</p>
          {places.map((place, index) => (
            <label key={place}>
              {place}
              <select disabled={busy} required value={selection[index]} onChange={(event) => {
                setSelection(selection.map((id, slot) => slot === index ? event.target.value : id));
              }}>
                <option value="">Select a participant</option>
                {participants.map(({ _id, name, points }) => (
                  <option key={_id} value={_id} disabled={selection[index] !== _id && selection.includes(_id)}>
                    {name || 'Participant'} ({points} points, ID ends in {_id.slice(-6)})
                  </option>
                ))}
              </select>
            </label>
          ))}
          {participants.length < places.length && <p className="muted">Three registered participants are needed to publish winners.</p>}
          <div className="row wrap">
            <button className="btn" disabled={busy || !canPublish}>{busy ? 'Saving…' : 'Publish winners'}</button>
            {published.length > 0 && (
              <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => save([])}>Clear published results</button>
            )}
          </div>
        </form>
      )}
    </>
  );
}
