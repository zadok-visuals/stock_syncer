import { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, Outlet, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Package, Users, Contact, Bell, LogOut, CreditCard, User, Menu, AlertTriangle, Printer, ShoppingCart, ReceiptText } from 'lucide-react';
import LockedScreen from '../components/LockedScreen';
import api from '../utils/api';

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

    // ── Every hook is declared here, above the `if (!user)` return below. ──
    // They used to straddle that early return, so the hook count swung between
    // 2 and 6 depending on whether `user` was populated, which is exactly the
    // ordering React forbids.
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [overdueCount, setOverdueCount] = useState(0);
    const [licenseStatus, setLicenseStatus] = useState(null);
    const [bannerDismissed, setBannerDismissed] = useState(false);

    // Handle escape key for logout modal
    useEffect(() => {
        if (!showLogoutModal) return;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowLogoutModal(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showLogoutModal]);

    useEffect(() => {
        if (!user || user.role !== 'SUPER_ADMIN') return;

        let cancelled = false;
        const fetchOverdue = async () => {
            try {
                const res = await api.get('/super-admin/billing');
                if (!cancelled && res.data && res.data.summary) {
                    setOverdueCount(res.data.summary.totalOverdue || 0);
                }
            } catch (err) {
                console.error('Failed to fetch overdue count', err);
            }
        };
        fetchOverdue();
        return () => { cancelled = true; };
    }, [user]);

    // License expiry banner
    useEffect(() => {
        if (!user || (user.role !== 'SUPERMARKET_ADMIN' && user.role !== 'VENDOR')) return;

        let cancelled = false;
        const fetchLicense = async () => {
            try {
                const res = await api.get('/dashboard/license-status');
                if (!cancelled && res.data && res.data.license_expires_at) {
                    setLicenseStatus(res.data);
                }
            } catch (err) {
                console.error('Failed to fetch license status', err);
            }
        };
        fetchLicense();
        return () => { cancelled = true; };
    }, [user]);

    // ── End of hooks. Safe to return early from here on. ──

    if (!user) {
        return (
            <div className="app-loading">
                <div className="app-loading-spinner" />
                <span>Loading…</span>
            </div>
        );
    }

    const handleLogoutClick = () => {
        setShowLogoutModal(true);
    };

    const confirmLogout = () => {
        logout();
        navigate('/login');
    };

    const cancelLogout = () => {
        setShowLogoutModal(false);
    };

    const closeMobileMenu = () => {
        setIsMobileMenuOpen(false);
    };

    const showBanner = !bannerDismissed &&
        licenseStatus &&
        licenseStatus.daysRemaining !== null &&
        ((licenseStatus.status === 'trial' && licenseStatus.daysRemaining <= 14) ||
         (licenseStatus.status !== 'trial' && licenseStatus.daysRemaining <= 7));

    const isActive = (path) => location.pathname === path ? 'active' : '';

    return (
        <div className="app-layout">
            {/* Mobile Sidebar Overlay */}
            {isMobileMenuOpen && (
                <div className="sidebar-overlay" onClick={closeMobileMenu}></div>
            )}

            <aside className={`sidebar ${isMobileMenuOpen ? 'mobile-open' : ''}`}>
                <div style={{ paddingBottom: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.2)' }}>
                    <div className="user-info" style={{ gap: '1rem' }}>
                        <div className="user-avatar" style={{ width: '40px', height: '40px' }}>
                            <User size={20} />
                        </div>
                        <div className="user-details" style={{ color: 'white' }}>
                            <span className="user-name" style={{ color: 'white', fontSize: '1rem' }}>{user.name}</span>
                            <span className="user-role" style={{ color: 'rgba(255,255,255,0.8)' }}>{roleLabel(user.role)}</span>
                        </div>
                    </div>
                </div>
                <nav>
                    <ul className="sidebar-nav">
                        {user.role === 'SUPERMARKET_ADMIN' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')} onClick={closeMobileMenu}>
                                        <LayoutDashboard size={20} /> Dashboard Home
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/products" className={isActive('/dashboard/products')} onClick={closeMobileMenu}>
                                        <Package size={20} /> Products
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/print-labels" className={isActive('/dashboard/print-labels')} onClick={closeMobileMenu}>
                                        <Printer size={20} /> Print Labels
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/staff/pos" className={isActive('/staff/pos')} onClick={closeMobileMenu}>
                                        <ShoppingCart size={20} /> Point of Sale
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/staff/pos/history" className={isActive('/staff/pos/history')} onClick={closeMobileMenu}>
                                        <ReceiptText size={20} /> Sales History
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/vendors" className={isActive('/dashboard/vendors')} onClick={closeMobileMenu}>
                                        <Contact size={20} /> Vendors
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/staff" className={isActive('/dashboard/staff')} onClick={closeMobileMenu}>
                                        <Users size={20} /> Staff Accounts
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/alerts" className={isActive('/dashboard/alerts')} onClick={closeMobileMenu}>
                                        <Bell size={20} /> Alert Centre
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/billing" className={isActive('/dashboard/billing')} onClick={closeMobileMenu}>
                                        <CreditCard size={20} /> Platform Billing
                                    </Link>
                                </li>
                            </>
                        )}
                        
                        {user.role === 'SUPERMARKET_STAFF' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')} onClick={closeMobileMenu}>
                                        <Package size={20} /> Stock Update
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/print-labels" className={isActive('/dashboard/print-labels')} onClick={closeMobileMenu}>
                                        <Printer size={20} /> Print Labels
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/staff/pos" className={isActive('/staff/pos')} onClick={closeMobileMenu}>
                                        <ShoppingCart size={20} /> Point of Sale
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/staff/pos/history" className={isActive('/staff/pos/history')} onClick={closeMobileMenu}>
                                        <ReceiptText size={20} /> Sales History
                                    </Link>
                                </li>
                            </>
                        )}

                        {user.role === 'VENDOR' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')} onClick={closeMobileMenu}>
                                        <LayoutDashboard size={20} /> Vendor Home
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/stock" className={isActive('/dashboard/stock')} onClick={closeMobileMenu}>
                                        <Package size={20} /> Global Stock
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/alerts" className={isActive('/dashboard/alerts')} onClick={closeMobileMenu}>
                                        <Bell size={20} /> Alert Centre
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/billing" className={isActive('/dashboard/billing')} onClick={closeMobileMenu}>
                                        <CreditCard size={20} /> Billing & Account
                                    </Link>
                                </li>
                            </>
                        )}

                        {user.role === 'SUPER_ADMIN' && (
                            <>
                                <li>
                                    <Link to="/dashboard" className={isActive('/dashboard')} onClick={closeMobileMenu}>
                                        <LayoutDashboard size={20} /> Super Admin Home
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/dashboard/billing" className={isActive('/dashboard/billing')} onClick={closeMobileMenu}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <CreditCard size={20} /> Platform Billing
                                            </span>
                                            {overdueCount > 0 && (
                                                <span className="status-badge" style={{ background: '#ef4444', color: 'white', padding: '0.1rem 0.5rem', fontSize: '0.75rem', borderRadius: '1rem' }}>
                                                    {overdueCount}
                                                </span>
                                            )}
                                        </div>
                                    </Link>
                                </li>
                            </>
                        )}
                    </ul>
                </nav>

                {/* Logout at the very bottom */}
                <div className="sidebar-footer">
                    <button className="logout-btn" onClick={handleLogoutClick}>
                        <LogOut size={20} /> Logout
                    </button>
                </div>
            </aside>

            <div className="main-area">
                {/* Top Header Bar */}
                <header className={`top-header ${!isMobileMenuOpen ? 'mobile-nav-primary' : ''}`}>
                    <div className="top-header-left">
                        <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>StockSync</h2>
                    </div>
                    <div className="top-header-right">
                        <button className="mobile-menu-btn" onClick={() => setIsMobileMenuOpen(true)}>
                            <Menu size={24} />
                        </button>
                    </div>
                </header>

                <main className="main-content">
                    {/* License / Trial Expiry Banner */}
                    {showBanner && (() => {
                        const isTrial = licenseStatus.status === 'trial';
                        const expired = licenseStatus.daysRemaining < 0;
                        const daysAbs = Math.abs(licenseStatus.daysRemaining);
                        const expiryDate = licenseStatus.license_expires_at
                            ? new Date(licenseStatus.license_expires_at).toLocaleDateString()
                            : '';

                        let message;
                        let linkText;

                        if (isTrial) {
                            if (expired) {
                                message = `Your 14-day free trial ended ${daysAbs} day${daysAbs !== 1 ? 's' : ''} ago. Please add a payment method to restore full access.`;
                                linkText = 'Choose a plan';
                            } else if (licenseStatus.daysRemaining === 0) {
                                message = 'Your 14-day free trial ends today! Please add a payment method to avoid losing access.';
                                linkText = 'Choose a plan';
                            } else {
                                message = `Your 14-day free trial ends in ${licenseStatus.daysRemaining} day${licenseStatus.daysRemaining !== 1 ? 's' : ''}. Please add a payment method to avoid losing access.`;
                                linkText = 'Add payment method';
                            }
                        } else {
                            if (expired) {
                                message = `Your license expired ${daysAbs} day${daysAbs !== 1 ? 's' : ''} ago.`;
                                linkText = 'Renew now';
                            } else if (licenseStatus.daysRemaining === 0) {
                                message = 'Your license expires today!';
                                linkText = 'Renew now';
                            } else {
                                message = `Your license expires in ${licenseStatus.daysRemaining} day${licenseStatus.daysRemaining !== 1 ? 's' : ''} (${expiryDate}).`;
                                linkText = 'Renew now';
                            }
                        }

                        return (
                            <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                gap: '1rem', flexWrap: 'wrap',
                                background: expired ? 'rgba(220,38,38,0.08)' : isTrial ? 'rgba(59,130,246,0.08)' : 'rgba(217,119,6,0.08)',
                                border: `1px solid ${expired ? '#dc2626' : isTrial ? '#3b82f6' : '#d97706'}`,
                                borderRadius: '10px', padding: '12px 16px', marginBottom: '1.25rem',
                                color: expired ? '#991b1b' : isTrial ? '#1d4ed8' : '#92400e'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                                    <span style={{ fontWeight: 500 }}>
                                        {message}
                                        {' '}
                                        <Link
                                            to="/dashboard/billing"
                                            style={{ color: 'inherit', fontWeight: 700, textDecoration: 'underline' }}
                                        >
                                            {linkText}
                                        </Link>
                                    </span>
                                </div>
                                <button
                                    onClick={() => setBannerDismissed(true)}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontSize: '1.2rem', lineHeight: 1, flexShrink: 0 }}
                                    aria-label="Dismiss warning"
                                >
                                    &times;
                                </button>
                            </div>
                        );
                    })()}
                    
                    {(() => {
                        const isRestrictedRoute = !location.pathname.includes('/billing') && !location.pathname.includes('/settings');
                        const tenantStatus = user.tenant_subscription_status;
                        const vendorStatus = user.vendor_subscription_status;

                        const isTenantExpired = (user.role === 'SUPERMARKET_ADMIN' || user.role === 'SUPERMARKET_STAFF') && tenantStatus === 'read_only';
                        const isTenantSuspended = (user.role === 'SUPERMARKET_ADMIN' || user.role === 'SUPERMARKET_STAFF') && tenantStatus === 'suspended';
                        const isVendorExpired = user.role === 'VENDOR' && vendorStatus === 'read_only';
                        const isVendorSuspended = user.role === 'VENDOR' && vendorStatus === 'suspended';

                        if (isRestrictedRoute && (isTenantSuspended || isVendorSuspended)) {
                            return <LockedScreen reason="suspended" />;
                        }
                        if (isRestrictedRoute && (isTenantExpired || isVendorExpired)) {
                            return <LockedScreen reason="expired" />;
                        }
                        return <Outlet />;
                    })()}
                </main>
            </div>

            {/* Logout Confirmation Modal */}
            {showLogoutModal && (
                <div className="logout-modal-overlay" onClick={cancelLogout}>
                    <div className="logout-modal-content" onClick={(e) => e.stopPropagation()}>
                        <h2>Log Out?</h2>
                        <p>You are about to log out of StockSync. Any unsaved changes will be lost. Are you sure you want to continue?</p>
                        <div className="logout-modal-actions">
                            <button className="btn btn-outline" onClick={cancelLogout}>Cancel</button>
                            <button className="btn btn-danger" onClick={confirmLogout}>Yes, Log Out</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
