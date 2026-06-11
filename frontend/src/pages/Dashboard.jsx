import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

const Dashboard = () => {
  const { user, logout } = useContext(AuthContext);

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <h2>StockSync</h2>
        <ul className="sidebar-nav">
          <li><button className="active">Dashboard</button></li>
          <li><button>Products</button></li>
          <li><button>Inventory</button></li>
          <li style={{ marginTop: '2rem' }}><button onClick={logout}>Sign Out</button></li>
        </ul>
      </aside>
      
      <main className="main-content">
        <header style={{ marginBottom: '2rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
          <h1>Welcome, {user?.name}</h1>
          <p className="text-muted">Role: {user?.role}</p>
        </header>

        <div className="card">
          <h3>Quick Stats</h3>
          <p style={{ marginTop: '1rem' }}>This is the main dashboard area. Protected route logic ensures only authenticated users can see this.</p>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
