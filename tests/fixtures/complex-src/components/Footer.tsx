import React from 'react';
export default function Footer() {
  return (
    <footer style={{ padding: '18px 24px', color: '#667', fontSize: 13, display: 'flex', justifyContent: 'space-between', maxWidth: 1240, margin: '0 auto' }}>
      <span>Maylands Family Clinic · 66 Central Avenue, Maylands WA</span>
      <span>
        <a href="#privacy">Privacy</a> · <a href="#terms">Terms</a> · <a href="#help">Help</a>
      </span>
    </footer>
  );
}
