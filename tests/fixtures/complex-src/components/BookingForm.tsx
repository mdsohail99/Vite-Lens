import React, { useState } from 'react';
export default function BookingForm() {
  const [done, setDone] = useState(false);
  return (
    <section style={{ background: 'white', borderRadius: 12, padding: 20 }}>
      <h2 style={{ marginTop: 0, fontSize: 18 }}>Book an appointment</h2>
      <form onSubmit={(e) => { e.preventDefault(); setDone(true); }} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <label>
          Patient name
          <input required placeholder="Full name" style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #ccd' }} />
        </label>
        <label>
          Phone
          <input type="tel" placeholder="04xx xxx xxx" style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #ccd' }} />
        </label>
        <label>
          Doctor
          <select style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #ccd' }}>
            <option>Dr Sohail</option>
            <option>Dr Patel</option>
            <option>Dr Nguyen</option>
          </select>
        </label>
        <label>
          Date
          <input type="date" style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #ccd' }} />
        </label>
        <fieldset style={{ border: '1px solid #e3e6ea', borderRadius: 8, gridColumn: '1 / -1' }}>
          <legend>Visit type</legend>
          <label style={{ marginRight: 18 }}><input type="radio" name="visit" defaultChecked /> In person</label>
          <label style={{ marginRight: 18 }}><input type="radio" name="visit" /> Phone</label>
          <label><input type="checkbox" /> Interpreter needed</label>
        </fieldset>
        <label style={{ gridColumn: '1 / -1' }}>
          Notes
          <textarea rows={3} placeholder="Anything the doctor should know" style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 8, border: '1px solid #ccd' }} />
        </label>
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="submit" style={{ background: '#123c5e', color: 'white', border: 'none', padding: '11px 22px', borderRadius: 9, cursor: 'pointer', fontWeight: 700 }}>Book appointment</button>
          <button type="reset" style={{ padding: '11px 18px', borderRadius: 9 }}>Clear</button>
          {done && <span role="status" style={{ color: '#2e7d32', fontWeight: 600 }}>Booked — SMS sent to patient.</span>}
        </div>
      </form>
    </section>
  );
}
