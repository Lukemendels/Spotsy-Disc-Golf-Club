import React from 'react';
import type { Officer } from '../types';
import { useClub } from '../lib/clubhouse';

export function Contact() {
  const { info } = useClub();
  return info.email ? (
    <a className="textlink" href={'mailto:' + info.email}>
      {info.email}
    </a>
  ) : (
    <p>
      Questions? Talk to the organizer at the check-in table at the{' '}
      <a className="textlink" href="#/play">
        next club event
      </a>
      .
    </p>
  );
}
export function LeadershipPage({ officers }: { officers: Officer[] }) {
  return (
    <section className="panel space-y-4">
      <h1 className="title">Get in touch</h1>
      <Contact />
      {officers.map((o) => (
        <div key={o.id} className="border-t border-slate-200 pt-4">
          <p className="eyebrow">{o.roleTitle}</p>
          <h2 className="text-xl font-bold">{o.name}</h2>
          <p>{o.bio}</p>
        </div>
      ))}
    </section>
  );
}
