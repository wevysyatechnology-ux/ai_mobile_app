import { useState } from 'react';
import { membersService } from '../services/membersService';
import type { MemberWithDetails } from '../types/database';

interface Props {
  member: MemberWithDetails;
  onClose: () => void;
  onDone: (updated: { email: string | null }) => void;
}

/**
 * Admin modal for resetting a member's password and / or correcting the
 * email they use to sign in. Both fields are optional; blank field = no
 * change. Admin must type the current e-mail in a confirm box before we
 * submit so typos like 'financials' vs 'financial' can't lock someone out
 * silently.
 */
export default function ResetAccountModal({ member, onClose, onDone }: Props) {
  const currentEmail = (member.email || '').trim();
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState(currentEmail);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailChanged = newEmail.trim().toLowerCase() !== currentEmail.toLowerCase();

  async function handleSubmit() {
    setError(null);

    const trimmedPw = newPassword.trim();
    const trimmedEmail = newEmail.trim().toLowerCase();
    const trimmedConfirm = confirmEmail.trim().toLowerCase();

    if (!trimmedPw && !emailChanged) {
      setError('Nothing to change — enter a new password or a new email.');
      return;
    }
    if (trimmedPw && trimmedPw.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Email format looks off — please check.');
      return;
    }
    if (trimmedConfirm !== trimmedEmail) {
      setError('Confirm the email exactly (lower-case, no extra spaces).');
      return;
    }

    setSubmitting(true);
    try {
      const options: { new_password?: string; new_email?: string } = {};
      if (trimmedPw) options.new_password = trimmedPw;
      if (emailChanged) options.new_email = trimmedEmail;
      const result = await membersService.resetMemberAccount(member.id, options);
      onDone({ email: result.email });
    } catch (e: any) {
      setError(e?.message || 'Could not update the account. Please try once more.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
        padding: '1rem',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '12px',
          padding: '1.5rem',
          width: '100%',
          maxWidth: '480px',
          border: '1px solid var(--border-color)',
          color: 'var(--text-primary)',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: '1.125rem' }}>
          Reset account for {member.full_name}
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', marginBottom: '1.25rem' }}>
          Change the password, the email, or both. Blank fields stay as they are.
        </p>

        <Field label="New password (leave blank to keep current)">
          <input
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="min 6 characters"
            style={inputStyle}
            autoComplete="off"
            spellCheck={false}
          />
          {newPassword && newPassword !== newPassword.trim() ? (
            <Hint tone="warn">Trailing spaces will be stripped before saving.</Hint>
          ) : null}
        </Field>

        <Field label="Email (what they type to sign in)">
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="name@example.com"
            style={inputStyle}
            autoComplete="off"
            spellCheck={false}
          />
          <Hint tone={emailChanged ? 'warn' : 'muted'}>
            {emailChanged
              ? `Changes from "${currentEmail}" to "${newEmail.trim().toLowerCase()}".`
              : `Current: ${currentEmail || '— not set —'}`}
          </Hint>
        </Field>

        <Field label="Type the email again to confirm">
          <input
            type="email"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            placeholder="type the email exactly"
            style={inputStyle}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>

        {error ? (
          <div
            style={{
              marginTop: '0.75rem',
              padding: '0.625rem 0.875rem',
              borderRadius: '8px',
              backgroundColor: 'rgba(255, 77, 77, 0.1)',
              color: 'var(--danger)',
              fontSize: '0.8125rem',
            }}
          >
            {error}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} style={ghostBtn} disabled={submitting}>
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} style={primaryBtn} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '0.875rem' }}>
      <label
        style={{
          display: 'block',
          fontSize: '0.75rem',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          marginBottom: '0.375rem',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function Hint({ children, tone }: { children: React.ReactNode; tone: 'muted' | 'warn' }) {
  return (
    <div
      style={{
        marginTop: '0.375rem',
        fontSize: '0.75rem',
        color: tone === 'warn' ? '#FFA500' : 'var(--text-muted)',
      }}
    >
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.625rem 0.75rem',
  borderRadius: '8px',
  border: '1px solid var(--border-color)',
  backgroundColor: 'var(--bg-tertiary)',
  color: 'var(--text-primary)',
  fontSize: '0.875rem',
  boxSizing: 'border-box',
};

const primaryBtn: React.CSSProperties = {
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: 'var(--accent-primary)',
  color: 'var(--bg-primary)',
  fontSize: '0.875rem',
  fontWeight: 600,
  cursor: 'pointer',
};

const ghostBtn: React.CSSProperties = {
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  border: '1px solid var(--border-color)',
  backgroundColor: 'transparent',
  color: 'var(--text-secondary)',
  fontSize: '0.875rem',
  cursor: 'pointer',
};
