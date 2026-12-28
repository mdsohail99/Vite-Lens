import React from 'react';
export default function Header({ clinicName, tab, onTab }: { clinicName: string; tab: string; onTab: (t: string) => void }) {
  const tabs = ['overview', 'patients', 'bookings', 'settings'];
  return (
    <header style={{ background: '#123c5e', color: 'white', padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 26 }}>✚</span>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>{clinicName}</h1>
          <small style={{ opacity: 0.8 }}>Staff dashboard</small>
        </div>
      </div>
      <nav style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
        {tabs.map((t) => (
          <button key={t} onClick={() => onTab(t)} style={{ background: tab === t ? 'white' : 'transparent', color: tab === t ? '#123c5e' : 'white', border: '1px solid rgba(255,255,255,.5)', borderRadius: 8, padding: '6px 14px', textTransform: 'capitalize', cursor: 'pointer' }}>
            {t}
          </button>
        ))}
      </nav>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <img src="https://i.pravatar.cc/64?img=12" alt="Dr Sohail avatar" width={36} height={36} style={{ borderRadius: '50%' }} />
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Dr Sohail</div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>GP · Room 3</div>
        </div>
      </div>
    </header>
  );
}
