import React from 'react';
import Footer from '../components/Footer';

const Contact = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-light)' }}>
      <main style={{ flex: 1, padding: '2rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="card" style={{ maxWidth: '600px', width: '100%', padding: '2rem', textAlign: 'center' }}>
          <h1 style={{ marginBottom: '1rem', fontSize: '2rem', color: 'var(--primary)' }}>Contact Us</h1>
          
          <p style={{ marginBottom: '2rem', fontSize: '1.1rem', color: 'var(--text-muted)' }}>
            Have questions about StockSync? We'd love to hear from you.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '2rem' }}>
            <div>
              <h3 style={{ marginBottom: '0.5rem', color: 'var(--text)' }}>Email Support</h3>
              <a 
                href="mailto:admin@visibbu.com" 
                style={{ fontSize: '1.2rem', color: 'var(--primary)', textDecoration: 'none', fontWeight: 'bold' }}
              >
                admin@visibbu.com
              </a>
            </div>

            <div>
              <h3 style={{ marginBottom: '0.5rem', color: 'var(--text)' }}>WhatsApp Support</h3>
              <a 
                href="https://wa.me/2349161020581" 
                target="_blank" 
                rel="noopener noreferrer"
                style={{ fontSize: '1.2rem', color: '#25D366', textDecoration: 'none', fontWeight: 'bold' }}
              >
                Chat with us on WhatsApp
              </a>
            </div>
          </div>

          <div className="alert alert-warning" style={{ background: '#fff3cd', color: '#856404', padding: '1rem', borderRadius: '8px', textAlign: 'left', fontSize: '0.9rem' }}>
            <strong>Note:</strong> For urgent platform issues, please include your supermarket or company name in your message so we can assist you faster.
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Contact;
