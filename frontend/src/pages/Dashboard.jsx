import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, Outlet, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Package, Users, Contact, Bell, LogOut, CreditCard, User } from 'lucide-react';

const roleLabel = (role) => {
    switch(role) {
        case 'SUPER_ADMIN': return 'Super Admin';
        case 'SUPERMARKET_ADMIN': return 'Supermarket Admin';
        case 'SUPERMARKET_STAFF': return 'Staff';
        case 'VENDOR': return 'Vendor';
        default: return role;
    }
};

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

                        {user.role === 'VENDOR' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')}>
                                        <LayoutDashboard size={20} /> Vendor Home
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/stock" className={isActive('/dashboard/stock')}>
                                        <Package size={20} /> Global Stock
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/alerts" className={isActive('/dashboard/alerts')}>
                                        <Bell size={20} /> Alert Centre
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/billing" className={isActive('/dashboard/billing')}>
                                        <CreditCard size={20} /> Billing & Account
                                    </Link>
                                </li>
                            </>
                        )}

                        {user.role === 'SUPER_ADMIN' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')}>
                                        <LayoutDashboard size={20} /> Super Admin Home
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/billing" className={isActive('/dashboard/billing')}>
                                        <CreditCard size={20} /> Platform Billing
                                    </Link>
                                </li>
                            </>
                        )}
                    </ul>
                </nav>

                {/* Logout at the very bottom */}
                <div className="sidebar-footer">
                    <button className="logout-btn" onClick={handleLogout}>
                        <LogOut size={20} /> Logout
                    </button>
                </div>
            </aside>

            <div className="main-area">
                {/* Top Header Bar */}
                <header className="top-header">
                    <div className="top-header-left">
                        <h3>Welcome back</h3>
                    </div>
                    <div className="top-header-right">
                        <div className="user-info">
                            <div className="user-avatar">
                                <User size={18} />
                            </div>
                            <div className="user-details">
                                <span className="user-name">{user.name}</span>
                                <span className="user-role">{roleLabel(user.role)}</span>
                            </div>
                        </div>
                    </div>
                </header>

                <main className="main-content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
};

export default Dashboard;
