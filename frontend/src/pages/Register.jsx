import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { API_URL } from '../utils/api';

const Register = () => {
  const [searchParams] = useSearchParams();
  const presetRole = searchParams.get('role') || 'SUPERMARKET_ADMIN';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(presetRole);
  const [tenantName, setTenantName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const body = { name, email, password, role };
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
    <div className="auth-layout">
      <div className="card auth-card">
        <h2 style={{ textAlign: 'center', marginBottom: '2rem' }}>Create Account</h2>
        
        {error && <div className="alert alert-error">{error}</div>}
        
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="name">Full Name</label>
            <input 
              type="text" 
              id="name"
              className="form-control" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              required 
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input 
              type="email" 
              id="email"
              className="form-control" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required 
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input 
              type="password" 
              id="password"
              className="form-control" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required 
            />
            <small className="text-muted" style={{ marginTop: '0.25rem', fontSize: '0.8rem' }}>
              Min 8 chars, mixed case, at least 1 number.
            </small>
          </div>

          <div className="form-group">
            <label htmlFor="role">Account Type</label>
            <select 
              id="role"
              className="form-control"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="SUPERMARKET_ADMIN">Supermarket Admin</option>
              <option value="SUPERMARKET_STAFF">Supermarket Staff</option>
              <option value="VENDOR">Vendor</option>
            </select>
          </div>

          {role === 'SUPERMARKET_ADMIN' && (
            <div className="form-group">
              <label htmlFor="tenantName">Supermarket Name</label>
              <input 
                type="text" 
                id="tenantName"
                className="form-control"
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
          
          <button type="submit" className="btn" style={{ width: '100%', marginTop: '1rem' }} disabled={loading}>
            {loading ? 'Creating Account...' : 'Register'}
          </button>

          <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem' }}>
            Already have an account? <Link to="/login">Sign In</Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default Register;
