import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Footer, Pill } from '../components/Layout.jsx';
import SiteHeader from '../components/SiteHeader.jsx';
import { rememberReferralCustomer } from '../runtime/referrals.js';
import { SITE } from '../site.config.js';

export const meta = {
  title: 'Referral Dashboard Preview | Yogacharya Ravinder',
  description: 'A preview of the referral prizes and leaderboard.',
  fonts: ['instrument-sans', 'inter'],
};

const prizes = [
  { place: '1st place', tone: 'gold' },
  { place: '2nd place', tone: 'silver' },
  { place: '3rd place', tone: 'bronze' },
];
const invalidLink = 'This dashboard link is invalid. Check the link you received and try again.';

export default function ReferralDashboard() {
  const [standings, setStandings] = useState(null);
  const [winnerIds, setWinnerIds] = useState([]);
  const [boardError, setBoardError] = useState(false);
  const [registrationMessage, setRegistrationMessage] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [customer, setCustomer] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const refIds = new URLSearchParams(window.location.search).getAll('refId');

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
              const message = `Hi! I’ve been taking live yoga classes with Yogacharya Ravinder and enjoying the health benefits. Come join me!\n\n${link.href}`;
              setShareUrl(`https://wa.me/?text=${encodeURIComponent(message)}`);
            }
          }
        } catch {
          if (signal.aborted) return;
          setRegistrationMessage('Registration is unavailable right now. Please try again later.');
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

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <SiteHeader />
      <main id="main" className="ref-dashboard">
        <section className="ref-dashboard__hero" aria-labelledby="ref-title">
          <div className="wrap wrap--md center">
            <Pill tone="orange">Referral program preview</Pill>
            <h1 id="ref-title" className="h1">Refer friends. <span>Win prizes.</span></h1>
            <p className="ref-dashboard__intro">Invite friends to join our yoga community and climb the referral leaderboard.</p>
            {customer && (
              <dl className="ref-dashboard__profile">
                <div><dt>Your name</dt><dd>{customer.name || 'Participant'}</dd></div>
                <div><dt>Your referral points</dt><dd>{customer.points ?? customer.refCount ?? 0}</dd></div>
              </dl>
            )}
            <h2 className="ref-dashboard__prize-heading">Grand prizes</h2>
            <ol className="ref-dashboard__prizes" role="list">
              {prizes.map(({ place, tone }) => (
                <li key={tone} className={`ref-prize ref-prize--${tone}`}>
                  <span className="ref-prize__icon"><Icon name="award" size={34} strokeWidth={1.5} /></span>
                  <h3>{place}</h3>
                  <p>Prize to be revealed</p>
                </li>
              ))}
            </ol>
            {registrationMessage ? (
              <p className="ref-dashboard__error" role="status">{registrationMessage}</p>
            ) : shareUrl ? (
              <div className="ref-dashboard__refer">
                <a className="btn btn--primary" href={shareUrl} target="_blank" rel="noopener noreferrer">
                  Refer Now <Icon name="whatsapp" size={18} />
                </a>
              </div>
            ) : (
              <details className="ref-dashboard__refer">
                <summary className="btn btn--primary">Refer Now <Icon name="arrow" size={18} /></summary>
                <p>Open your personal dashboard link to share a referral on WhatsApp.</p>
              </details>
            )}
          </div>
        </section>
        <section className="ref-dashboard__board wrap wrap--sm" aria-labelledby="ref-leaderboard">
          <div className="ref-dashboard__board-heading">
            <h2 id="ref-leaderboard" className="h2">{winnerIds.length ? 'Referral leaderboard' : 'Live leaderboard'}</h2>
            {winnerIds.length > 0 && <Pill>Official winners first</Pill>}
          </div>
          <div className="ref-dashboard__table">
            <table aria-labelledby="ref-leaderboard">
              <thead>
                <tr><th scope="col">{winnerIds.length ? 'Place' : 'Rank'}</th><th scope="col">Participant</th></tr>
              </thead>
              <tbody>
                {standings?.map(({ _id, name }, index) => (
                  <tr key={_id} className={customer?._id === _id ? 'ref-dashboard__current-row' : undefined}>
                    <td className="ref-dashboard__rank-cell">
                      {prizes[index] ? (
                        <span className={`ref-rank ref-rank--medal ref-prize--${prizes[index].tone}`}
                          role="img" aria-label={prizes[index].place}>
                          <Icon name="award" size={26} strokeWidth={1.5} />
                        </span>
                      ) : <span className="ref-rank">{index + 1}</span>}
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
        </section>
      </main>
      <Footer links={ [['Join Classes', '/#pricing'], ['Class Schedule', '/#classes'], ['FAQ', '/#faq']] } />
    </>
  );
}
