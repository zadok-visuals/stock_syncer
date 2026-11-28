import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { resetPasswordCall } from '../utils/api';
import PasswordInput from '../components/PasswordInput';

// Mirrors the backend rule in auth.controller.js so the user is told before
// submitting rather than after.
const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!PASSWORD_RULE.test(password)) {
      setError('Password must be at least 8 characters long, contain mixed case and at least one number.');
      return;
    }

    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await resetPasswordCall(token, password);
      setDone(true);
      setTimeout(() => navigate('/login'), 2500);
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
          <h1>Choose a new password</h1>
          <p>Pick something at least 8 characters long with upper and lower case letters and a number.</p>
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
              <h2 className="desktop-title">Set a new password</h2>
            </div>
            <div className="mobile-title-container">
              <h2 className="mobile-title">Set a new password</h2>
              <p className="mobile-subtitle">Almost done</p>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            {!token ? (
              <>
                <div className="alert alert-error">
                  This reset link is missing its token. Please use the link from
                  your email, or request a new one.
                </div>
                <p className="register-link-text">
                  <Link to="/forgot-password">Request a new reset link</Link>
                </p>
              </>
            ) : done ? (
              <>
                <div className="alert alert-success">
                  Your password has been updated. Taking you to sign in...
                </div>
                <p className="register-link-text">
                  <Link to="/login">Sign in now</Link>
                </p>
              </>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                  <label htmlFor="password" className="auth-label">New password</label>
                  <PasswordInput
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    showStrength={true}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '2rem' }}>
                  <label htmlFor="confirm" className="auth-label">Confirm new password</label>
                  <PasswordInput
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    showStrength={false}
                  />
                </div>

                <button type="submit" className="btn btn-login" disabled={loading}>
                  {loading ? (
                    <><span className="spinner"></span> Updating...</>
                  ) : (
                    'Update password'
                  )}
                </button>

                <p className="register-link-text">
                  <Link to="/login">Back to sign in</Link>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
