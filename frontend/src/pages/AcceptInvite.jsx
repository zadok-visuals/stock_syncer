import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { API_URL } from '../utils/api';
import PasswordInput from '../components/PasswordInput';
import Footer from '../components/Footer';

const AcceptInvite = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [inviteData, setInviteData] = useState(null);

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing invitation token.');
      setLoading(false);
      return;
    }

    const verifyToken = async () => {
      try {
        const response = await fetch(`${API_URL}/invitations/verify?token=${token}`);
        const data = await response.json();
        
        if (!response.ok) throw new Error(data.error || 'Failed to verify token');
        
        setInviteData(data);
        if (data.name) {
          setName(data.name);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    verifyToken();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!termsAccepted) {
      setError('You must accept the Terms of Service and Privacy Policy.');
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      const response = await fetch(`${API_URL}/invitations/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          name,
          password,
          termsAccepted: true,
          termsVersion: 'v1.0 June 2025'
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to complete setup');

      // Success
      navigate('/login', { state: { message: 'Account created successfully! Please log in.' } });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '4rem' }}>Verifying your invitation...</div>;
  }

  return (
    <div className="auth-split-layout">
      <div className="auth-split-left">
        <div className="auth-split-left-content">
          <h1>Streamline your supermarket operations</h1>
          <p>Join StockSync to manage inventory, track vendors, and sync stock across multiple branches seamlessly.</p>
        </div>
        <img src="/auth-mockup.png" alt="StockSync Dashboard" className="auth-mockup-img" />
      </div>
      
      <div className="auth-split-right" style={{ position: 'relative' }}>
        <div className="auth-split-form-container">
          <h2>Complete Your Setup</h2>
          
          {error && <div className="alert alert-error">{error}</div>}
          
          {!inviteData && !loading && (
            <div style={{ textAlign: 'center', marginTop: '1rem' }}>
              <p>Please ask your administrator to resend the invitation.</p>
              <Link to="/login" className="btn btn-outline" style={{ display: 'inline-block', marginTop: '1rem' }}>Go to Login</Link>
            </div>
          )}

          {inviteData && (
            <form onSubmit={handleSubmit}>
              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="auth-label">Email</label>
                <input 
                  type="email" 
                  className="form-control auth-input" 
                  value={inviteData.email} 
                  disabled 
                  style={{ background: '#f8f9fa', color: '#6c757d' }}
                />
                <small className="text-muted" style={{ display: 'block', marginTop: '0.25rem', fontSize: '0.8rem' }}>
                  This is the email address your invitation was sent to.
                </small>
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label htmlFor="name" className="auth-label">Name</label>
                <input 
                  type="text" 
                  id="name"
                  className="form-control auth-input" 
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. John Doe"
                  required 
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="auth-label">Create a Password</label>
                <PasswordInput 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  showStrength={true}
                />
              </div>

              <div className="form-group" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginTop: '1.5rem', background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
                <input 
                  type="checkbox" 
                  id="terms" 
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  required
                  style={{ marginTop: '0.25rem' }}
                />
                <label htmlFor="terms" style={{ margin: 0, fontWeight: 'normal', fontSize: '0.9rem', lineHeight: '1.4' }}>
                  I have read and agree to the <a href="/terms-of-service" target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>Terms of Service</a> and <a href="/privacy-policy" target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>Privacy Policy</a>.
                </label>
              </div>

              <button type="submit" className="btn" style={{ width: '100%', padding: '0.85rem', marginTop: '1.5rem', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={submitting || !termsAccepted}>
                {submitting ? (
                  <><span className="spinner"></span> Setting up account...</>
                ) : (
                  'Complete Setup'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default AcceptInvite;
