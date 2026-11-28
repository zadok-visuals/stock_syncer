import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPasswordCall } from '../utils/api';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await forgotPasswordCall(email);
      // The endpoint answers the same way whether or not the address exists,
      // so the UI must not imply either.
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-split-layout">
      <div className="auth-split-left">
        <div className="auth-split-left-content">
          <h1>Forgot your password?</h1>
          <p>We&apos;ll email you a link to choose a new one. The link is valid for 15 minutes.</p>
        </div>
        <img src="/auth-mockup.png" alt="StockSync Dashboard" className="auth-mockup-img" />
      </div>

      <div className="auth-split-right">
        <div className="mobile-auth-wrapper">
          <div className="mobile-brand-header">
            <div className="mobile-brand-logo">StockSync</div>
            <div className="mobile-brand-tagline">Keep your shelves full, automatically.</div>
          </div>

          <div className="auth-split-form-container">
            <div className="desktop-title-container">
              <h2 className="desktop-title">Reset your password</h2>
            </div>
            <div className="mobile-title-container">
              <h2 className="mobile-title">Reset your password</h2>
              <p className="mobile-subtitle">We&apos;ll send you a reset link</p>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            {sent ? (
              <>
                <div className="alert alert-success">
                  If that email address has a StockSync account, a password reset
                  link is on its way. It expires in 15 minutes.
                </div>
                <p className="register-link-text">
                  <Link to="/login">Back to sign in</Link>
                </p>
              </>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="form-group" style={{ marginBottom: '2rem' }}>
                  <label htmlFor="email" className="auth-label">Email</label>
                  <input
                    type="email"
                    id="email"
                    className="form-control auth-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    required
                  />
                </div>

                <button type="submit" className="btn btn-login" disabled={loading}>
                  {loading ? (
                    <><span className="spinner"></span> Sending...</>
                  ) : (
                    'Send reset link'
                  )}
                </button>

                <p className="register-link-text">
                  Remembered it? <Link to="/login">Back to sign in</Link>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
