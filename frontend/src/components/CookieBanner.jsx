import { useState } from 'react';
import { Link } from 'react-router-dom';

const readConsent = () => {
  try {
    return localStorage.getItem('cookie_consent');
  } catch {
    // Private browsing / blocked storage: treat as not yet consented.
    return null;
  }
};

const CookieBanner = () => {
  // Derived from storage on first render rather than set inside an effect, so
  // the banner does not flash in after paint.
  const [isVisible, setIsVisible] = useState(() => !readConsent());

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
