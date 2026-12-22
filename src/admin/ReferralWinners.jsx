import { useEffect, useState } from 'react';
import { api } from './api.js';

const places = ['First place', 'Second place', 'Third place'];
const emptySelection = ['', '', ''];

export default function ReferralWinners() {
  const [participants, setParticipants] = useState(null);
  const [hideManual, setHideManual] = useState(false);
  const [published, setPublished] = useState([]);
  const [selection, setSelection] = useState(emptySelection);
  const [pointsId, setPointsId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api('/referrals/customers', { signal: controller.signal })
      .then(({ standings, winnerIds }) => {
        setParticipants(standings);
        setPublished(winnerIds);
        setSelection(winnerIds.length ? winnerIds : emptySelection);
      })
      .catch((error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);

  const addParticipant = async (event) => {
    event.preventDefault();
    if (busy || !participants) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const customerId = String(fields.get('customerId') ?? '').trim();
    const name = String(fields.get('name') ?? '').trim();
    setError('');
    setMessage('');
    if (!customerId && !name) {
      setError('Enter a name to add a participant without a HighLevel contact ID.');
      return;
    }
    setBusy(true);
    try {
      const { customer, created, restored } = await api('/referrals/customers', {
        method: 'POST', body: customerId ? { customerId } : { name },
      });
      setParticipants((list) => list.some(({ _id }) => _id === customer._id)
        ? list.map((participant) => participant._id === customer._id ? customer : participant)
        : [...list, customer]);
      form.reset();
      setMessage(created || restored ? 'Participant added.' : 'This contact is already registered.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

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
      setParticipants((list) => list.map((participant) => participant._id === customer._id ? { ...participant, ...customer } : participant));
      setMessage('Point adjustment saved.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const canPublish = selection.every(Boolean) && new Set(selection).size === places.length;
  const pointsCustomer = participants?.find(({ _id }) => _id === pointsId);
  const visibleParticipants = hideManual ? participants?.filter(({ manual }) => !manual) : participants;

  const removeParticipant = async (id, name) => {
    if (busy) return;
    const isWinner = published.includes(id);
    const warning = isWinner ? ' This also takes the published winners off the leaderboard until you publish a new set.' : '';
    if (!window.confirm(`Remove ${name || 'this participant'} from the referral dashboard? They can rejoin by reopening their personal link.${warning}`)) return;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/referrals/customers/' + id, { method: 'DELETE' });
      setParticipants((list) => list.filter(({ _id }) => _id !== id));
      setSelection((current) => current.map((selected) => selected === id ? '' : selected));
      if (pointsId === id) setPointsId('');
      if (isWinner) setPublished([]);
      setMessage('Participant removed.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="ph">
        <h1>Referral winners</h1>
        <a href="/ref-dashboard/" target="_blank" rel="noopener">View leaderboard ↗</a>
      </header>
      {error && <p className="err" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!participants && !error && <p role="status">Loading participants…</p>}
      <div className="referral-admin-cards">
        {participants && (
          <form className="card pad" onSubmit={addParticipant}>
            <h2>Add participant</h2>
            <p>Enter a HighLevel contact ID or add a participant by name.</p>
            <label>
              HighLevel contact ID (optional)
              <input name="customerId" maxLength={128} autoComplete="off" disabled={busy} />
            </label>
            <label>
              Name for manual registration
              <input name="name" maxLength={120} disabled={busy} />
            </label>
            <button className="btn" disabled={busy}>Add participant</button>
          </form>
        )}
        {participants?.length > 0 && (
          <form className="card pad" onSubmit={adjustPoints}>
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
                  Added to {pointsCustomer.refCount ?? 0} earned points. Use a negative number to subtract points or 0 to reset. The minimum total is 0.
                </small>
              </label>
            )}
            <button className="btn" disabled={!pointsCustomer || busy}>Save adjustment</button>
          </form>
        )}
        {participants && (
          <form className="card pad" onSubmit={(event) => { event.preventDefault(); if (canPublish && !busy) void save(selection); }}>
            <h2>Publish winners</h2>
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
      </div>
      {participants && (
        <section aria-labelledby="referral-customers">
          <div className="row wrap">
            <h2 id="referral-customers">Customers</h2>
            <label className="check">
              <input type="checkbox" checked={hideManual} onChange={(event) => setHideManual(event.target.checked)} />
              Hide manual participants
            </label>
          </div>
          {participants.length === 0 ? <p className="muted">No participants have registered yet.</p> :
            visibleParticipants.length === 0 ? <p className="muted">No participants with a HighLevel contact ID.</p> : (
            <div className="card referral-customers">
              <table className="tbl tbl--static" aria-labelledby="referral-customers">
                <thead><tr><th scope="col">Name</th><th scope="col">Contact ID</th><th scope="col">Earned points</th><th scope="col">Total points</th><th scope="col">Actions</th></tr></thead>
                <tbody>
                  {visibleParticipants.map(({ _id, name, customerId, manual, refCount, points }) => (
                    <tr key={_id}>
                      <td>{name || 'Participant'}</td>
                      <td>{manual ? 'Manual participant' : <code>{customerId || '—'}</code>}</td>
                      <td>{refCount ?? 0}</td>
                      <td>{points}</td>
                      <td><button type="button" className="linkbtn danger" disabled={busy}
                        aria-label={`Remove ${name || 'participant'}`} onClick={() => removeParticipant(_id, name)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
