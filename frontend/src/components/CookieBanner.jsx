import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const CookieBanner = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem('cookie_consent');
    if (!consent) {
      setIsVisible(true);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem('cookie_consent', 'accepted');
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div style={{
      position: 'fixed',
      bottom: 0,
      left: 0,
      right: 0,
      background: '#1a1b1e',
      color: '#ffffff',
      padding: '1rem',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 9999,
      boxShadow: '0 -4px 6px -1px rgba(0, 0, 0, 0.1)'
    }}>
      <div style={{
        maxWidth: '1200px',
        width: '100%',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        flexWrap: 'wrap'
      }}>
        <p style={{ margin: 0, fontSize: '0.9rem', flex: '1 1 auto', minWidth: '280px' }}>
          StockSync uses essential cookies to keep you logged in and the platform running. By continuing, you agree to our <Link to="/privacy-policy" style={{ color: '#4dabf7', textDecoration: 'underline' }}>Privacy Policy</Link>.
        </p>
        <button 
          onClick={handleAccept}
          className="btn"
          style={{ 
            background: '#ffffff', 
            color: '#1a1b1e', 
            padding: '0.5rem 1.5rem', 
            whiteSpace: 'nowrap',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: 'bold'
          }}
        >
          Got it
        </button>
      </div>
    </div>
  );
};

export default CookieBanner;
