import React from 'react';
const stats = [
  { label: 'Appointments today', value: '42', delta: '+6 vs yesterday' },
  { label: 'Patients waiting', value: '7', delta: 'Avg wait 12 min' },
  { label: 'Results to review', value: '18', delta: '3 urgent' },
  { label: 'Vaccines in stock', value: '126', delta: 'Expires Aug 2027' },
];
export default function StatsGrid() {
  return (
    <section aria-label="Key numbers" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
      {stats.map((s) => (
        <article key={s.label} style={{ background: 'white', borderRadius: 12, padding: 18 }}>
          <div style={{ fontSize: 13, color: '#667' }}>{s.label}</div>
          <div style={{ fontSize: 34, fontWeight: 800, margin: '6px 0' }}>{s.value}</div>
          <div style={{ fontSize: 13, color: '#2e7d32' }}>{s.delta}</div>
        </article>
      ))}
    </section>
  );
}
