import { useState, useContext } from 'react';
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
      // A store still awaiting approval is not a failed sign-in; say so plainly
      // rather than letting it read as a bad password.
      if (err.pendingApproval) {
        setError('Your account is pending approval. You will receive an email once it is activated.');
      } else {
        setError(err.message);
      }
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
              <h2 className="desktop-title">Sign in to StockSync</h2>
            </div>
            <div className="mobile-title-container">
              <h2 className="mobile-title">Welcome back</h2>
              <p className="mobile-subtitle">Sign in to your account</p>
            </div>
          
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
            
            <p style={{ textAlign: 'right', marginTop: '-1.25rem', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
              <Link to="/forgot-password">Forgot password?</Link>
            </p>

            <button type="submit" className="btn btn-login" disabled={loading}>
              {loading ? (
                <><span className="spinner"></span> Signing in...</>
              ) : (
                'Sign In'
              )}
            </button>

            <p className="register-link-text">
              Don't have an account? <Link to="/register">Register here</Link>
            </p>
          </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
