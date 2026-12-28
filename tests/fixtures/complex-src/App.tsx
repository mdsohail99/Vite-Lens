import React, { useState } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import StatsGrid from './components/StatsGrid';
import PatientTable from './components/PatientTable';
import BookingForm from './components/BookingForm';
import Footer from './components/Footer';

export default function App() {
  const [tab, setTab] = useState('overview');
  const [showBanner, setShowBanner] = useState(true);
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', margin: 0, background: '#f6f7f9', minHeight: '100vh' }}>
      <Header clinicName="Maylands Family Clinic" onTab={setTab} tab={tab} />
      <div style={{ display: 'flex', gap: 20, padding: 20, maxWidth: 1240, margin: '0 auto' }}>
        <Sidebar tab={tab} onTab={setTab} />
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {showBanner && (
            <section style={{ background: '#fff7e6', border: '1px solid #f0d9a0', borderRadius: 12, padding: 16, display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <strong>Flu clinic this Saturday</strong>
                <p style={{ margin: '4px 0 0' }}>Walk-ins welcome from 9am to 1pm. Bring your Medicare card.</p>
              </div>
              <button onClick={() => setShowBanner(false)}>Dismiss</button>
            </section>
          )}
          <StatsGrid />
          <PatientTable />
          <BookingForm />
        </main>
      </div>
      <Footer />
    </div>
  );
}
