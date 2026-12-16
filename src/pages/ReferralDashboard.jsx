import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Footer, Pill } from '../components/Layout.jsx';
import SiteHeader from '../components/SiteHeader.jsx';
import { rememberReferralCustomer } from '../runtime/referrals.js';
import { SITE } from '../site.config.js';

export const meta = {
  title: 'Referral Dashboard | Yogacharya Ravinder',
  description: 'View referral prizes and the leaderboard.',
  fonts: ['instrument-sans', 'inter'],
};

const prizes = [
  { place: '1st place', tone: 'gold', medal: '🥇', prize: 'Yoga Kit', detail: 'Yoga Mat + Water Bottle' },
  { place: '2nd place', tone: 'silver', medal: '🥈', prize: 'Yoga Mat' },
  { place: '3rd place', tone: 'bronze', medal: '🥉', prize: 'Water Bottle' },
];
const invalidLink = 'This dashboard link is invalid. Check the link you received and try again.';
const participantsPerPage = 10;

export default function ReferralDashboard() {
  const [standings, setStandings] = useState(null);
  const [page, setPage] = useState(1);
  const [winnerIds, setWinnerIds] = useState([]);
  const [boardError, setBoardError] = useState(false);
  const [registrationMessage, setRegistrationMessage] = useState('');
  const [registrationPending, setRegistrationPending] = useState(false);
  const [referralUrl, setReferralUrl] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [customer, setCustomer] = useState(null);
  const linkInput = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const refIds = new URLSearchParams(window.location.search).getAll('refId');
    setRegistrationPending(refIds.length > 0);

    async function loadLeaderboard() {
      if (refIds.length > 0) {
        try {
          if (refIds.length !== 1 || !refIds[0]) {
            setRegistrationMessage(invalidLink);
          } else {
            const response = await fetch('/api/referrals/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refId: refIds[0] }),
              signal,
            });
            if (response.status === 400 || response.status === 404) {
              setRegistrationMessage(invalidLink);
            } else if (!response.ok) {
              setRegistrationMessage('Registration is unavailable right now. Please try again later.');
            } else {
              const { customer } = await response.json();
              setCustomer(customer);
              rememberReferralCustomer(refIds[0]);
              const link = new URL('/', SITE.url);
              link.searchParams.set('refById', refIds[0]);
              setReferralUrl(link.href);
              const message = `Hi! I’ve been taking live yoga classes with Yogacharya Ravinder and enjoying the health benefits. Come join me!\n\n${link.href}`;
              setShareUrl(`https://wa.me/?text=${encodeURIComponent(message)}`);
            }
          }
        } catch {
          if (signal.aborted) return;
          setRegistrationMessage('Registration is unavailable right now. Please try again later.');
        } finally {
          if (!signal.aborted) setRegistrationPending(false);
        }
      }

      try {
        const response = await fetch('/api/referrals/leaderboard', { signal });
        if (!response.ok) throw new Error('Leaderboard unavailable');
        const data = await response.json();
        setStandings(data.standings);
        setWinnerIds(data.winnerIds ?? []);
      } catch {
        if (!signal.aborted) setBoardError(true);
      }
    }

    loadLeaderboard();
    return () => controller.abort();
  }, []);

  const rank = standings?.find(({ _id }) => _id === customer?._id)?.pointsRank;
  const pageCount = Math.ceil((standings?.length ?? 0) / participantsPerPage);
  const pageOffset = (page - 1) * participantsPerPage;
  const visibleStandings = standings?.slice(pageOffset, pageOffset + participantsPerPage);

  async function copyReferralLink() {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopyMessage('Link copied.');
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      setCopyMessage('Select and copy the link manually.');
    }
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <SiteHeader />
      <main id="main" className="ref-dashboard">
        <section className="ref-dashboard__hero" aria-labelledby="ref-title">
          <div className="wrap wrap--md ref-dashboard__hero-layout">
            <div>
              <h1 id="ref-title">Refer friends.<br /><span>Win prizes.</span></h1>
              <p className="ref-dashboard__intro">Invite friends to our live yoga classes and earn referral points.</p>
              <ul className="ref-dashboard__scoring" aria-label="How referral points are earned">
                <li><strong>1 point</strong> for a homepage visit</li>
                <li><strong>2 points total</strong> if your friend makes a purchase</li>
              </ul>
            </div>
            <section className="ref-dashboard__share" aria-labelledby="ref-share-heading">
              <h2 id="ref-share-heading">Your referral link</h2>
              {referralUrl ? (
                <>
                  <input ref={linkInput} aria-labelledby="ref-share-heading" type="url" readOnly value={referralUrl} />
                  <div className="ref-dashboard__actions">
                    <a className="btn btn--primary" href={shareUrl} target="_blank" rel="noopener noreferrer">
                      <Icon name="whatsapp" size={18} /> Share on WhatsApp
                    </a>
                    <button className="btn btn--outline" type="button" onClick={copyReferralLink}>Copy link</button>
                  </div>
                  <p className="ref-dashboard__copy-status" role="status">{copyMessage}</p>
                </>
              ) : (
                <p role="status">{registrationMessage || (registrationPending
                  ? 'Loading your referral link…'
                  : 'Open your personal dashboard link to share a referral.')}</p>
              )}
            </section>
          </div>
          {customer && (
            <div className="wrap wrap--md">
              <dl className="ref-dashboard__profile">
                <div className="ref-dashboard__profile-name"><dt>Your name</dt><dd>{customer.name || 'Participant'}</dd></div>
                <div><dt>Visit points</dt><dd>{customer.homepageVisits ?? 0}</dd></div>
                <div><dt>Referral points</dt><dd>{customer.points ?? customer.refCount ?? 0}</dd></div>
                <div><dt>Points rank</dt><dd>{rank ? `#${rank}` : '—'}</dd></div>
              </dl>
            </div>
          )}
        </section>
        <div className="wrap wrap--md ref-dashboard__competition">
          <section className="ref-dashboard__podium" aria-labelledby="ref-prizes">
            <h2 id="ref-prizes">Grand prizes</h2>
            <ol className="ref-dashboard__prizes">
              {prizes.map(({ place, tone, medal, prize, detail }) => (
                <li key={tone} className={`ref-prize ref-prize--${tone}`}>
                  <div>
                    <span className="ref-prize__place"><span aria-hidden="true">{medal}</span> {place}</span>
                    <h3>{prize}</h3>
                    {detail && <small>{detail}</small>}
                  </div>
                  <span className="ref-prize__art" aria-hidden="true" />
                </li>
              ))}
            </ol>
            <p className="ref-dashboard__bonus">
              <span>Plus, Get a FREE Yoga Class for 15 Days!</span>
            </p>
          </section>
          <section className="ref-dashboard__board" aria-labelledby="ref-leaderboard">
            <div className="ref-dashboard__board-heading">
              <h2 id="ref-leaderboard">{winnerIds.length ? 'Referral leaderboard' : 'Live leaderboard'}</h2>
              {winnerIds.length > 0 && <Pill>Official winners</Pill>}
            </div>
            <div className="ref-dashboard__table">
              <table id="ref-standings" aria-labelledby="ref-leaderboard">
                <thead>
                  <tr><th scope="col">{winnerIds.length ? 'Place' : 'Rank'}</th><th scope="col">Participant</th></tr>
                </thead>
                <tbody>
                  {visibleStandings?.map(({ _id, name }, index) => (
                    <tr key={_id} className={customer?._id === _id ? 'ref-dashboard__current-row' : undefined}>
                      <td className="ref-dashboard__rank-cell">
                        {page === 1 && prizes[index] ? (
                          <span className={`ref-rank ref-rank--medal ref-prize--${prizes[index].tone}`}
                            role="img" aria-label={prizes[index].place}>
                            <Icon name="award" size={26} strokeWidth={1.5} />
                          </span>
                        ) : <span className="ref-rank">{pageOffset + index + 1}</span>}
                      </td>
                      <th scope="row">
                        {name || 'Participant'}
                        {customer?._id === _id && <span className="ref-dashboard__you">You</span>}
                        {winnerIds.includes(_id) && <small className="ref-dashboard__row-note">Official winner</small>}
                      </th>
                    </tr>
                  ))}
                  {!standings?.length && (
                    <tr><td colSpan={2}><span role="status">
                      {boardError ? 'The leaderboard is unavailable right now.'
                        : standings ? 'No participants yet.' : 'Loading standings…'}
                    </span></td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <nav className="ref-dashboard__pagination" aria-label="Leaderboard pagination">
                <button className="btn btn--outline" type="button" aria-controls="ref-standings"
                  disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                <span role="status">Page {page} of {pageCount}</span>
                <button className="btn btn--outline" type="button" aria-controls="ref-standings"
                  disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
              </nav>
            )}
          </section>
        </div>
      </main>
      <Footer links={ [['Join Classes', '/#pricing'], ['Class Schedule', '/#classes'], ['FAQ', '/#faq']] } />
    </>
  );
}
