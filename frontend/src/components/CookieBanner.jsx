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
    <div className="cookie-banner-container">
      <div className="cookie-banner-content">
        <p className="cookie-banner-text">
          StockSync uses essential cookies to keep you logged in. By continuing, you agree to our <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer" className="cookie-banner-link">Privacy Policy</Link>.
        </p>
        <button 
          onClick={handleAccept}
          className="cookie-btn"
        >
          Got it
        </button>
      </div>
    </div>
  );
};

export default CookieBanner;
