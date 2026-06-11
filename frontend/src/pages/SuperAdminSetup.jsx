import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_URL } from '../utils/api';
import PasswordInput from '../components/PasswordInput';

const SuperAdminSetup = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  
  const [status, setStatus] = useState('checking'); // checking, available, blocked
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    // Check if a super admin already exists
    fetch(`${API_URL}/auth/setup-status`)
      .then(res => res.json())
      .then(data => {
        if (data.hasSuperAdmin) {
          setStatus('blocked');
        } else {
          setStatus('available');
        }
      })
      .catch(err => {
        console.error(err);
        setError('Failed to check setup status.');
        setStatus('error');
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!termsAccepted) {
      setError('You must accept the Terms of Service and Privacy Policy.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role: 'SUPER_ADMIN', termsAccepted: true, termsVersion: 'v1.0 June 2025' }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }
      
      alert('Super Admin created! You can now log in.');
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (status === 'checking') return <p style={{ padding: '2rem', textAlign: 'center' }}>Checking platform status...</p>;
  if (status === 'error') return <p style={{ padding: '2rem', textAlign: 'center', color: 'red' }}>{error}</p>;

  if (status === 'blocked') {
    return (
      <div className="auth-layout">
        <div className="card auth-card" style={{ textAlign: 'center' }}>
          <h2 style={{ color: 'var(--error)' }}>Setup Disabled</h2>
          <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>
            A Super Admin account has already been created for this platform. 
            Additional administrators must be invited from the Super Admin dashboard.
          </p>
        </div>
      </div>
    );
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
        <h2 style={{ textAlign: 'center', marginBottom: '1rem' }}>Initial Platform Setup</h2>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '0.9rem' }}>
          Create the master account to manage all tenants and platform settings.
        </p>
        
        {error && <div className="alert alert-error">{error}</div>}
        
        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="auth-label">Full Name</label>
            <input type="text" className="form-control auth-input" value={name} onChange={e => setName(e.target.value)} required />
          </div>

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="auth-label">Master Email</label>
            <input type="email" className="form-control auth-input" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="auth-label">Secure Password</label>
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
          
          <button type="submit" className="btn" style={{ width: '100%', padding: '0.85rem', marginTop: '1rem', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={loading || !termsAccepted}>
            {loading ? (
              <><span className="spinner"></span> Setting up...</>
            ) : (
              'Create Master Account'
            )}
          </button>
        </form>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminSetup;
