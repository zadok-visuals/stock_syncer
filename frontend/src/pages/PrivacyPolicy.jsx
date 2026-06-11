import React from 'react';
import Footer from '../components/Footer';

const PrivacyPolicy = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-light)' }}>
      <main style={{ flex: 1, padding: '2rem 1rem' }}>
        <div className="card" style={{ maxWidth: '800px', margin: '0 auto', padding: '2rem' }}>
          <h1 style={{ marginBottom: '1rem', fontSize: '2rem', color: 'var(--primary)' }}>Privacy Policy</h1>
          <p className="text-muted" style={{ marginBottom: '2rem' }}>Last updated: June 2025</p>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Introduction</h2>
            <p>Welcome to StockSync. This Privacy Policy explains what information we collect, how we use it, and your rights regarding your data. StockSync is owned and operated by Visibbu.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>What Data We Collect</h2>
            <p>We collect the following types of information when you use our platform:</p>
            <ul style={{ marginLeft: '1.5rem', marginTop: '0.5rem' }}>
              <li><strong>Personal Information:</strong> Names, email addresses, and phone numbers.</li>
              <li><strong>Business Information:</strong> Supermarket names, vendor company names.</li>
              <li><strong>Platform Data:</strong> Stock levels, product names, and thresholds.</li>
              <li><strong>Usage Data:</strong> Device and browser information, IP addresses, and interaction data.</li>
            </ul>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>How We Use Your Data</h2>
            <p>We use the data collected to:</p>
            <ul style={{ marginLeft: '1.5rem', marginTop: '0.5rem' }}>
              <li>Provide and maintain the StockSync service.</li>
              <li>Send critical low-stock alerts and email notifications.</li>
              <li>Manage your account and subscription billing.</li>
              <li>Improve platform performance and user experience.</li>
            </ul>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Data Sharing</h2>
            <p>We do not sell your personal or business data. We only share information with trusted third-party service providers (such as email delivery platforms and cloud hosting providers) strictly necessary to operate the platform.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Data Storage and Security</h2>
            <p>Your data is stored securely on reputable cloud infrastructure. We implement industry-standard encryption both at rest and in transit to protect your information from unauthorized access.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Data Retention</h2>
            <p>We retain your data for as long as your account remains active. Upon requesting account deletion, all personal and business data will be permanently removed from our systems within 30 days.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Your Rights</h2>
            <p>You have the right to request access to your data, correct any inaccurate information, or request the deletion of your account. To exercise these rights, please contact us at <a href="mailto:admin@visibbu.com">admin@visibbu.com</a>.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Cookies</h2>
            <p>We use only essential cookies required for session management and to keep you logged in. We do not use advertising or third-party tracking cookies.</p>
          </section>

          <section style={{ marginBottom: '2rem' }}>
            <h2>Governing Law</h2>
            <p>This Privacy Policy is governed by and construed in accordance with the laws of the Federal Republic of Nigeria.</p>
          </section>

          <section>
            <h2>Contact Us</h2>
            <p>If you have any questions or concerns about this Privacy Policy, please contact us at <a href="mailto:admin@visibbu.com">admin@visibbu.com</a>.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PrivacyPolicy;
