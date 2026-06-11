import React, { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import PasswordInput from '../components/PasswordInput';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/');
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
          <h1 className="text-white">Streamline your supermarket operations</h1>
          <p>Join StockSync to manage inventory, track vendors, and sync stock across multiple branches seamlessly.</p>
        </div>
        <img src="/auth-mockup.png" alt="StockSync Dashboard" className="auth-mockup-img" />
      </div>
      
      <div className="auth-split-right">
        <div className="auth-split-form-container">
          <h2>Sign in to StockSync</h2>
          
          {error && <div className="alert alert-error">{error}</div>}
          
          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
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
            
            <div className="form-group" style={{ marginBottom: '2rem' }}>
              <label htmlFor="password" className="auth-label">Password</label>
              <PasswordInput 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                showStrength={false}
              />
            </div>
            
            <button type="submit" className="btn" style={{ width: '100%', padding: '0.85rem', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={loading}>
              {loading ? (
                <><span className="spinner"></span> Signing in...</>
              ) : (
                'Sign In'
              )}
            </button>

            <p style={{ textAlign: 'center', marginTop: '2rem', fontSize: '0.9rem', color: 'var(--text)' }}>
              Don't have an account? <Link to="/register" style={{ fontWeight: '600' }}>Register here</Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;
