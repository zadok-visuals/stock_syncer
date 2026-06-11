import React from 'react';
import { Link } from 'react-router-dom';

const Unauthorized = () => {
  return (
    <div className="auth-layout">
      <div className="card auth-card" style={{ textAlign: 'center' }}>
        <h2 style={{ color: 'var(--error)' }}>Access Denied</h2>
        <p style={{ marginBottom: '2rem' }}>You do not have permission to view this page.</p>
        <Link to="/" className="btn">Return to Dashboard</Link>
      </div>
    </div>
  );
};

export default Unauthorized;
