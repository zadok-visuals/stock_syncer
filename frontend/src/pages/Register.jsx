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
      setError('You must accept the Terms of Service and Privacy Policy.');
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
        <div className="auth-split-form-container">
          <h2>Create your account</h2>
        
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

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label htmlFor="role" className="auth-label">Account Type</label>
            <select 
              id="role"
              className="form-control auth-input"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={presetRole === 'VENDOR'} // Lock it if invited as vendor
            >
              <option value="SUPERMARKET_ADMIN">Supermarket Admin</option>
              {presetRole === 'VENDOR' && <option value="VENDOR">Vendor</option>}
            </select>
          </div>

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
              <><span className="spinner"></span> Creating Account...</>
            ) : (
              'Sign Up'
            )}
          </button>

          <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text)' }}>
            Already have an account? <Link to="/login" style={{ fontWeight: '600' }}>Sign in</Link>
          </p>
        </form>
        </div>
      </div>
    </div>
  );
};

export default Register;
