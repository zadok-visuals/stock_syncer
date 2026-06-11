import React from 'react';
import Footer from '../components/Footer';

const TermsOfService = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-light)' }}>
      <main style={{ flex: 1, padding: '2rem 1rem' }}>
        <div className="card" style={{ maxWidth: '800px', margin: '0 auto', padding: '2rem' }}>
          <h1 style={{ marginBottom: '1rem', fontSize: '2rem', color: 'var(--primary)' }}>Terms of Service</h1>
          <p className="text-muted" style={{ marginBottom: '2rem' }}>Last updated: June 2025</p>

          <section style={{ marginBottom: '2rem' }}>
            <h2>1. Introduction</h2>
            <p>Welcome to StockSync. These Terms of Service ("Terms") govern your access to and use of the StockSync platform. This agreement applies to all users, including Supermarket Admins, Staff, and Vendors.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>2. Acceptance of Terms</h2>
            <p>By registering for an account or accessing the StockSync platform, you agree to be bound by these Terms and our Privacy Policy. If you do not agree, you may not use the platform.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>3. Description of Service</h2>
            <p>StockSync is a software platform designed to provide vendor stock visibility and automated alerts. We act purely as an information conduit. We do not manage physical inventory, logistics, or guarantee the physical restocking of goods.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>4. User Responsibilities</h2>
            <ul style={{ marginLeft: '1.5rem', marginTop: '0.5rem' }}>
              <li><strong>Supermarket Admins and Staff</strong> are solely responsible for the accuracy and timeliness of the stock data entered into the platform.</li>
              <li><strong>Vendors</strong> are responsible for monitoring their dashboards and acting on low-stock alerts in a timely manner.</li>
              <li>Users must maintain the confidentiality of their login credentials and must not share them with unauthorized individuals.</li>
              <li>Users must not attempt to access data outside their permitted scope or tenant workspace.</li>
            </ul>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>5. Subscription and Billing</h2>
            <ul style={{ marginLeft: '1.5rem', marginTop: '0.5rem' }}>
              <li>Supermarket subscriptions are billed monthly at the agreed-upon rate.</li>
              <li>Vendor subscriptions are billed monthly based on the tier determined by the number of supermarkets they are connected to.</li>
              <li>Accounts will be deactivated (but not deleted) after 7 days of non-payment.</li>
              <li>No refunds are issued for partial months of service.</li>
            </ul>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>6. Intellectual Property</h2>
            <p>StockSync, including all its content, design, features, and source code, is the exclusive property of Visibbu. Users are granted a limited license to use the platform but may not copy, reverse-engineer, or redistribute any part of the software.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>7. Limitation of Liability</h2>
            <p>StockSync is provided "as is". To the maximum extent permitted by law, StockSync and Visibbu shall not be liable for any indirect, incidental, or consequential damages, including but not limited to losses arising from missed restocking, empty shelves, system downtime, or failure of users to act on alerts.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>8. Termination</h2>
            <p>We reserve the right to suspend or terminate accounts that violate these Terms, engage in fraudulent activity, or fail to pay subscription fees, without prior notice.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>9. Changes to Terms</h2>
            <p>We may update these terms periodically. We will notify all active users by email at least 14 days before any significant changes take effect.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>10. Governing Law</h2>
            <p>These Terms are governed by and construed in accordance with the laws of the Federal Republic of Nigeria.</p>
          </section>

          <section>
            <h2>Contact Us</h2>
            <p>If you have any questions regarding these Terms, please contact us at <a href="mailto:admin@visibbu.com">admin@visibbu.com</a>.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default TermsOfService;
