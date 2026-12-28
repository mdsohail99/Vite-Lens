import React, { useState } from 'react';
const patients = [
  { name: 'Aisha Khan', time: '9:00', reason: 'Check-up', status: 'Checked in' },
  { name: 'Liam O\'Brien', time: '9:20', reason: 'Blood test', status: 'Waiting' },
  { name: 'Mei Chen', time: '9:40', reason: 'Vaccination', status: 'In room' },
  { name: 'Noah Smith', time: '10:00', reason: 'Follow-up', status: 'Booked' },
  { name: 'Fatima Noor', time: '10:20', reason: 'Prescription', status: 'Booked' },
];
export default function PatientTable() {
  const [query, setQuery] = useState('');
  const shown = patients.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <section style={{ background: 'white', borderRadius: 12, padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Today's patients</h2>
        <label style={{ fontSize: 14 }}>
          Search{' '}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Patient name" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #ccd' }} />
        </label>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 14 }}>
        <thead>
          <tr style={{ textAlign: 'left', color: '#667', fontSize: 13 }}>
            <th style={{ padding: 8 }}>Time</th><th style={{ padding: 8 }}>Patient</th><th style={{ padding: 8 }}>Reason</th><th style={{ padding: 8 }}>Status</th><th style={{ padding: 8 }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((p) => (
            <tr key={p.name} style={{ borderTop: '1px solid #eef' }}>
              <td style={{ padding: 8 }}>{p.time}</td>
              <td style={{ padding: 8, fontWeight: 600 }}>{p.name}</td>
              <td style={{ padding: 8 }}>{p.reason}</td>
              <td style={{ padding: 8 }}><span style={{ background: '#e7f0f8', padding: '3px 10px', borderRadius: 999, fontSize: 13 }}>{p.status}</span></td>
              <td style={{ padding: 8 }}><button>Open file</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p style={{ color: '#667' }}>No patients match “{query}”.</p>}
    </section>
  );
}
