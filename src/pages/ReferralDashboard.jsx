import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Footer, Pill } from '../components/Layout.jsx';
import SiteHeader from '../components/SiteHeader.jsx';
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

export default function ReferralDashboard() {
  const [standings, setStandings] = useState(null);
  const [boardError, setBoardError] = useState(false);
  const [registrationMessage, setRegistrationMessage] = useState('');
  const [shareUrl, setShareUrl] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const refIds = new URLSearchParams(window.location.search).getAll('refId');

    async function loadLeaderboard() {
      if (refIds.length > 0) {
        try {
          if (refIds.length !== 1 || !refIds[0]) {
            setRegistrationMessage('This referral link is invalid.');
          } else {
            const response = await fetch('/api/referrals/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refId: refIds[0] }),
              signal,
            });
            if (response.status === 400 || response.status === 404) {
              setRegistrationMessage('This referral link is invalid.');
            } else if (!response.ok) {
              setRegistrationMessage('Registration is unavailable right now. Please try again later.');
            } else {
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
            {shareUrl ? (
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
        <section className="ref-dashboard__board wrap wrap--lg" aria-labelledby="ref-leaderboard">
          <div className="ref-dashboard__board-heading">
            <h2 id="ref-leaderboard" className="h2">Live leaderboard</h2>
            {registrationMessage && <p role="status">{registrationMessage}</p>}
          </div>
          <div className="ref-dashboard__table">
            <table aria-labelledby="ref-leaderboard">
              <thead>
                <tr><th scope="col">Rank</th><th scope="col">Participant</th><th scope="col">Referrals</th></tr>
              </thead>
              <tbody>
                {standings?.map(({ _id, name, refCount }, index) => (
                  <tr key={_id}>
                    <td><span className={prizes[index] ? `ref-rank ref-prize--${prizes[index].tone}` : 'ref-rank'}>{index + 1}</span></td>
                    <th scope="row">{name || 'Participant'}</th>
                    <td>{refCount ?? 0}</td>
                  </tr>
                ))}
                {!standings?.length && (
                  <tr><td colSpan={3}><span role="status">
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
