'use client';

import { useActionState } from 'react';
import { login, type LoginState } from '@/app/admin/actions';

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });
  return (
    <form action={action} className="admin-form">
      <div className="field">
        <label htmlFor="a-name">Your name</label>
        <input id="a-name" name="name" autoComplete="name" defaultValue={state.name ?? ''} key={state.name ?? ''} required />
      </div>
      <div className="field">
        <label htmlFor="a-pass">Passcode</label>
        <input id="a-pass" name="passcode" type="password" autoComplete="current-password" required />
      </div>
      {state.error ? <p className="field-note bad">{state.error}</p> : null}
      <button className="btn btn-block" disabled={pending}>
        {pending ? 'Checking…' : 'Sign in'}
      </button>
    </form>
  );
}
