import Icon from '../components/Icon.jsx';
import { Footer, Pill } from '../components/Layout.jsx';
import SiteHeader from '../components/SiteHeader.jsx';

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

const standings = [
  ['Ananya S.', 24],
  ['Rahul M.', 19],
  ['Priya K.', 16],
  ['Neha P.', 12],
  ['Vikram R.', 9],
];

export default function ReferralDashboard() {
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
            <details className="ref-dashboard__refer">
              <summary className="btn btn--primary">Refer Now <Icon name="arrow" size={18} /></summary>
              <p>Your personal referral link will appear here when the program launches.</p>
            </details>
          </div>
        </section>
        <section className="ref-dashboard__board wrap wrap--lg" aria-labelledby="ref-leaderboard">
          <div className="ref-dashboard__board-heading">
            <h2 id="ref-leaderboard" className="h2">Live leaderboard</h2>
            <Pill tone="orange">Sample standings</Pill>
          </div>
          <div className="ref-dashboard__table">
            <table aria-labelledby="ref-leaderboard">
              <thead>
                <tr><th scope="col">Rank</th><th scope="col">Participant</th><th scope="col">Referrals</th></tr>
              </thead>
              <tbody>
                {standings.map(([name, count], index) => (
                  <tr key={name}>
                    <td><span className={prizes[index] ? `ref-rank ref-prize--${prizes[index].tone}` : 'ref-rank'}>{index + 1}</span></td>
                    <th scope="row">{name}</th>
                    <td>{count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      <Footer links={ [['Join Classes', '/#pricing'], ['Class Schedule', '/#classes'], ['FAQ', '/#faq']] } />
    </>
  );
}
