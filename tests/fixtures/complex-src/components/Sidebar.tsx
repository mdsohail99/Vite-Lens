import React from 'react';
const links = [
  { id: 'overview', label: 'Overview', icon: '▦' },
  { id: 'patients', label: 'Patients', icon: '👥' },
  { id: 'bookings', label: 'Bookings', icon: '📅' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];
export default function Sidebar({ tab, onTab }: { tab: string; onTab: (t: string) => void }) {
  return (
    <aside style={{ width: 210, background: 'white', borderRadius: 12, padding: 16, height: 'fit-content' }}>
      <h2 style={{ fontSize: 13, textTransform: 'uppercase', color: '#667', marginTop: 0 }}>Menu</h2>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {links.map((l) => (
          <li key={l.id}>
            <button onClick={() => onTab(l.id)} style={{ width: '100%', textAlign: 'left', padding: '9px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', background: tab === l.id ? '#e7f0f8' : 'transparent', fontWeight: tab === l.id ? 700 : 400 }}>
              <span style={{ marginRight: 8 }}>{l.icon}</span>{l.label}
            </button>
          </li>
        ))}
      </ul>
      <hr style={{ border: 'none', borderTop: '1px solid #eee', margin: '16px 0' }} />
      <div style={{ fontSize: 13, color: '#556' }}>
        <p style={{ margin: '0 0 6px' }}><strong>Opening hours</strong></p>
        <p style={{ margin: 0 }}>Mon–Fri 8am–6pm<br />Sat 9am–1pm<br />Sun closed</p>
      </div>
    </aside>
  );
}
