import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LIMITS } from '@cv/shared';
import { GlassPanel } from '../components/GlassPanel';
import { PrimaryButton } from '../components/PrimaryButton';
import { socket } from '../lib/socket';
import { useGame } from '../store/game';

const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

/** P1: room code + first name. */
export function Join() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const join = useGame((s) => s.join);
  const [code, setCode] = useState(cleanCode(params.get('code') ?? ''));
  const [name, setName] = useState('');
  const [codeError, setCodeError] = useState('');
  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setCodeError('');
    setNameError('');
    if (code.length !== 4) return setCodeError('The room code has 4 characters. Check the projector.');
    if (!name.trim()) return setNameError('Enter your first name.');
    setBusy(true);
    if (!socket.connected) socket.connect();
    const error = await join(code, name);
    setBusy(false);
    if (!error) return navigate('/play');
    if (/name/i.test(error)) setNameError(error);
    else setCodeError(error);
  };

  return (
    <GlassPanel label="Join the game">
      <form className="flex flex-col gap-3.5" onSubmit={submit} noValidate>
        <h1 className="m-0 text-[20px] font-extrabold leading-[1.2] tracking-[-.01em]">
          Review applications for Kestrel Labs
        </h1>
        <p className="m-0 text-[15px] text-muted">12 candidates, 20 seconds each. Spot what a recruiter would.</p>

        <label className="flex flex-col gap-1.5">
          <span className="label">Room code</span>
          <input
            className="field tabular uppercase tracking-[.2em]"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            aria-invalid={!!codeError}
            aria-describedby={codeError ? 'code-error' : undefined}
            data-testid="code"
          />
          {codeError && (
            <span id="code-error" role="alert" className="text-[14px] font-semibold text-bad">
              {codeError}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="label">First name</span>
          <input
            className="field"
            value={name}
            maxLength={LIMITS.nameMax}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
            aria-invalid={!!nameError}
            aria-describedby={nameError ? 'name-error' : undefined}
            data-testid="name"
          />
          {nameError && (
            <span id="name-error" role="alert" className="text-[14px] font-semibold text-bad">
              {nameError}
            </span>
          )}
        </label>

        <PrimaryButton type="submit" disabled={busy} data-testid="join">
          {busy ? 'Joining…' : 'Join'}
        </PrimaryButton>
      </form>
    </GlassPanel>
  );
}
