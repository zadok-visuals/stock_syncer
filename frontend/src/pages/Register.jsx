import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { API_URL } from '../utils/api';
import PasswordInput from '../components/PasswordInput';

const Register = () => {
  const [searchParams] = useSearchParams();
  const presetRole = searchParams.get('role') || 'SUPERMARKET_ADMIN';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(presetRole);
  const [tenantName, setTenantName] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!termsAccepted) {
      setError('Please accept the terms to continue');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const body = { 
        name, 
        email, 
        password, 
        role, 
        termsAccepted: true,
        termsVersion: 'v1.0 June 2025' 
      };
      if (role === 'SUPERMARKET_ADMIN') {
        body.tenantName = tenantName;
      }

      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }
      
      navigate('/login');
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
          <h1>Streamline your supermarket operations</h1>
          <p>Join StockSync to manage inventory, track vendors, and sync stock across multiple branches seamlessly.</p>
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
              <h2 className="desktop-title">Create your account</h2>
            </div>
            <div className="mobile-title-container">
              <h2 className="mobile-title">Create your account</h2>
              <p className="mobile-subtitle">Set up your supermarket on StockSync</p>
            </div>
        
        {error && <div className="alert alert-error">{error}</div>}
        
        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label htmlFor="name" className="auth-label">Name</label>
            <input 
              type="text" 
              id="name"
              className="form-control auth-input" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              required 
            />
          </div>

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label htmlFor="email" className="auth-label">Email</label>
            <input 
              type="email" 
              id="email"
              className="form-control auth-input" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              required 
            />
          </div>
          
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label htmlFor="password" className="auth-label">Password</label>
            <PasswordInput 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              showStrength={true}
            />
          </div>

          <input type="hidden" name="role" value={role} />

          {role === 'SUPERMARKET_ADMIN' && (
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label htmlFor="tenantName" className="auth-label">Supermarket Name</label>
              <input 
                type="text" 
                id="tenantName"
                className="form-control auth-input"
                placeholder="e.g. ShopRite Lekki"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                required
              />
            </div>
          )}

          {role === 'VENDOR' && (
            <div className="alert" style={{ background: 'var(--bg-light)', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              To register as a Vendor, you must first be invited by a supermarket. Use the same email address that the supermarket used to invite you.
            </div>
          )}
          <div className="auth-terms-row custom-checkbox-container">
            <input 
              type="checkbox" 
              id="terms" 
              checked={termsAccepted}
              onChange={(e) => {
                setTermsAccepted(e.target.checked);
                if (e.target.checked && error === 'Please accept the terms to continue') {
                  setError('');
                }
              }}
              className="custom-checkbox-input"
            />
            <label htmlFor="terms" className="custom-checkbox-label">
              <span className="custom-checkbox-box"></span>
              <span className="custom-checkbox-text">
                I have read and agree to the <a href="/terms-of-service" target="_blank" rel="noreferrer">Terms of Service</a> and <a href="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</a>.
              </span>
            </label>
          </div>
          
          <button 
            type="submit" 
            className={`btn btn-login ${error === 'Please accept the terms to continue' ? 'btn-disabled-style' : ''}`} 
            disabled={loading}
            onClick={() => {
              if (!termsAccepted) {
                setError('Please accept the terms to continue');
              }
            }}
          >
            {loading ? (
              <><span className="spinner"></span> Creating Account...</>
            ) : (
              'Sign Up'
            )}
          </button>

          <p className="register-link-text">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </form>
        </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
