import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, Outlet, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Package, Users, Contact, Bell, LogOut } from 'lucide-react';

const Dashboard = () => {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();
    const location = useLocation();

    if (!user) {
        return <p>Loading...</p>;
    }

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const isActive = (path) => location.pathname === path ? 'active' : '';

    return (
        <div className="app-layout">
            <aside className="sidebar">
                <h2>StockSync</h2>
                <nav>
                    <ul className="sidebar-nav">
                        {user.role === 'SUPERMARKET_ADMIN' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')}>
                                        <LayoutDashboard size={20} /> Dashboard Home
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/products" className={isActive('/dashboard/products')}>
                                        <Package size={20} /> Products
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/vendors" className={isActive('/dashboard/vendors')}>
                                        <Contact size={20} /> Vendors
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/staff" className={isActive('/dashboard/staff')}>
                                        <Users size={20} /> Staff Accounts
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/alerts" className={isActive('/dashboard/alerts')}>
                                        <Bell size={20} /> Alert Centre
                                    </Link>
                                </li>
                            </>
                        )}
                        
                        {user.role === 'SUPERMARKET_STAFF' && (
                            <li>
                                <Link to="/dashboard" className={isActive('/dashboard')}>
                                    <Package size={20} /> Stock Update
                                </Link>
                            </li>
                        )}
                        
                        <li>
                            <button onClick={handleLogout} style={{ marginTop: 'auto' }}>
                                <LogOut size={20} /> Logout
                            </button>
                        </li>
                    </ul>
                </nav>
            </aside>
            <main className="main-content">
                <Outlet />
            </main>
        </div>
    );
};

export default Dashboard;
