import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const PasswordInput = ({ id, value, onChange, placeholder = '', required = true, showStrength = false }) => {
  const [showPassword, setShowPassword] = useState(false);

  // Strength calculation
  const calculateStrength = (pass) => {
    let score = 0;
    if (!pass) return 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[a-z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;
    return score; // Max 5
  };

  const strength = calculateStrength(value);

  const getStrengthColor = () => {
    if (strength <= 2) return '#dc3545'; // Weak (Red)
    if (strength === 3 || strength === 4) return '#ffc107'; // Medium (Yellow)
    if (strength === 5) return '#28a745'; // Strong (Green)
    return '#e9ecef';
  };

  const getStrengthLabel = () => {
    if (!value) return '';
    if (strength <= 2) return 'Weak';
    if (strength === 3 || strength === 4) return 'Medium';
    if (strength === 5) return 'Strong';
    return '';
  };

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          className="form-control"
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          style={{ paddingRight: '2.5rem' }}
        />
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          style={{
            position: 'absolute',
            right: '0.75rem',
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            padding: 0
          }}
          tabIndex="-1"
        >
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>

      {showStrength && value.length > 0 && (
        <div style={{ marginTop: '0.5rem' }}>
          <div style={{ display: 'flex', gap: '4px', height: '4px', marginBottom: '4px' }}>
            {[1, 2, 3, 4, 5].map((level) => (
              <div
                key={level}
                style={{
                  flex: 1,
                  background: level <= strength ? getStrengthColor() : '#e9ecef',
                  borderRadius: '2px',
                  transition: 'background 0.3s ease'
                }}
              />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
            <span style={{ color: getStrengthColor(), fontWeight: 'bold' }}>{getStrengthLabel()}</span>
            <span style={{ color: 'var(--text-muted)' }}>Min 8 chars, A-Z, a-z, 0-9</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default PasswordInput;
