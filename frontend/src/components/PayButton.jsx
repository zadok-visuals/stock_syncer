import React, { useState } from 'react';
import { useFlutterwave, closePaymentModal } from 'flutterwave-react-v3';
import api from '../utils/api';

const PayButton = ({ entityId, entityType, amount, email, name, onPaymentSuccess }) => {
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState(null); // null | 'success' | 'error'

    const config = {
        public_key: import.meta.env.VITE_FLW_PUBLIC_KEY,
        tx_ref: Date.now().toString(), // placeholder; overridden at call time
        amount: parseFloat(amount),
        currency: 'NGN',
        payment_options: 'card,mobilemoney,ussd',
        customer: {
            email: email || 'user@example.com',
            name: name || 'User',
        },
        customizations: {
            title: 'StockSync Subscription',
            description: `Monthly ${entityType} subscription fee`,
        },
    };

    const handleFlutterPayment = useFlutterwave(config);

    const initiatePayment = async () => {
        if (loading) return;
        setLoading(true);
        setStatus(null);
        try {
            const res = await api.post('/payments/initiate', {
                entityId,
                entityType,
                amount,
                email: email || 'user@example.com',
                name: name || 'User'
            });

            const tx_ref = res.data.tx_ref;

            handleFlutterPayment({
                ...config,
                tx_ref,
                callback: async (response) => {
                    closePaymentModal();
                    if (response.status === 'successful') {
                        try {
                            await api.post('/payments/verify', {
                                transaction_id: response.transaction_id,
                                tx_ref: response.tx_ref
                            });
                            setStatus('success');
                            if (onPaymentSuccess) onPaymentSuccess();
                        } catch (err) {
                            console.error('Verification failed', err);
                            setStatus('error');
                        }
                    } else {
                        setStatus('error');
                    }
                    setLoading(false);
                },
                onClose: () => {
                    setLoading(false);
                },
            });
        } catch (err) {
            console.error('Failed to initiate payment', err);
            setStatus('error');
            setLoading(false);
        }
    };

    if (status === 'success') {
        return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#16a34a', fontWeight: 600 }}>
                <span>✓</span> Payment Successful!
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
            <button
                className="btn btn-primary"
                onClick={initiatePayment}
                disabled={loading}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}
            >
                {loading ? <span className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }}></span> : null}
                {loading ? 'Processing...' : `Pay Now (₦${parseFloat(amount).toLocaleString()})`}
            </button>
            {status === 'error' && (
                <span style={{ fontSize: '0.75rem', color: '#dc2626' }}>
                    Payment failed. Please try again or contact support.
                </span>
            )}
        </div>
    );
};

export default PayButton;
