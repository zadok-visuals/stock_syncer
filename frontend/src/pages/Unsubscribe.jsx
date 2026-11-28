import { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { unsubscribeCall } from '../utils/api';

/**
 * Landing page for the Unsubscribe link in email footers, which arrive as
 * /unsubscribe?e=<address>&t=<signature>.
 *
 * The request is not fired automatically: mail clients and security scanners
 * prefetch links, which would silently unsubscribe people who never clicked.
 * The user confirms, and only then do we call the endpoint.
 */
const Unsubscribe = () => {
  const [searchParams] = useSearchParams();
  const email = searchParams.get('e') || '';
  const token = searchParams.get('t') || '';

  const [status, setStatus] = useState('idle'); // idle | working | done | error
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);

  useEffect(() => {
    if (!email || !token) {
      setStatus('error');
      setMessage('This unsubscribe link is incomplete. Please use the link exactly as it appears in the email.');
    }
  }, [email, token]);

  const confirm = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setStatus('working');

    try {
      const data = await unsubscribeCall(email, token);
      setStatus('done');
      setMessage(data.message || `${email} has been unsubscribed.`);
    } catch (err) {
      setStatus('error');
      setMessage(err.message);
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', background: 'var(--bg, #f8f9fb)' }}>
      <div style={{ background: 'white', padding: '2.5rem', borderRadius: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)', maxWidth: '520px', width: '100%' }}>
        <div style={{ fontWeight: 700, fontSize: '1.25rem', color: '#5c3b8a', marginBottom: '1.5rem' }}>StockSync</div>

        {status === 'done' ? (
          <>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>You&apos;re unsubscribed</h2>
            <p style={{ color: 'var(--text-muted, #6b7280)', lineHeight: 1.6 }}>{message}</p>
          </>
        ) : status === 'error' ? (
          <>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>We couldn&apos;t process that</h2>
            <p style={{ color: '#dc2626', lineHeight: 1.6 }}>{message}</p>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>Unsubscribe from StockSync emails</h2>
            <p style={{ color: 'var(--text-muted, #6b7280)', lineHeight: 1.6, marginBottom: '0.75rem' }}>
              Stop sending stock alerts, daily digests and billing reminders to{' '}
              <strong style={{ color: 'var(--text, #111827)' }}>{email}</strong>?
            </p>
            <p style={{ color: 'var(--text-muted, #6b7280)', fontSize: '0.85rem', lineHeight: 1.6, marginBottom: '1.75rem' }}>
              Account and security emails — invitations and password resets — will still be delivered.
            </p>
            <button className="btn btn-primary" onClick={confirm} disabled={status === 'working'}>
              {status === 'working' ? (<><span className="spinner"></span> Unsubscribing...</>) : 'Confirm unsubscribe'}
            </button>
          </>
        )}

        <p style={{ marginTop: '2rem', fontSize: '0.85rem' }}>
          <Link to="/login" style={{ color: 'var(--primary, #5c3b8a)' }}>Back to StockSync</Link>
        </p>
      </div>
    </div>
  );
};

export default Unsubscribe;
