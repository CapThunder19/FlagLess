import { describe, expect, it, vi } from 'vitest';
import { errorMessage } from './session';

vi.spyOn(console, 'error').mockImplementation(() => {});

describe('errorMessage', () => {
  it('shortens Compact assertion failures', () => {
    expect(errorMessage(new Error('failed assert: Wrong flag'))).toBe('Wrong flag');
  });

  it('unwraps a wallet FiberFailure hidden behind a midnight-js error', () => {
    const fiber = {
      _id: 'FiberFailure',
      message: '',
      cause: { _tag: 'Fail', failure: { _tag: 'Wallet.InsufficientFunds', message: 'Insufficient Funds: could not balance dust' } },
    };
    const err = new Error('balanceTx rejected the transaction.', { cause: fiber });
    const msg = errorMessage(err);
    expect(msg).toContain('balanceTx rejected the transaction.');
    expect(msg).toContain('Wallet.InsufficientFunds: Insufficient Funds: could not balance dust');
    expect(msg).toContain('needs more DUST');
  });

  it('shows the raw wallet error that midnight-js would otherwise redact', async () => {
    const { noteWalletError } = await import('./progress');
    noteWalletError('Lace balanceUnsealedTransaction', { type: 'DAppConnectorAPIError', code: 'InternalError', reason: 'Not enough DUST' });
    const msg = errorMessage(new Error('balanceTx rejected the transaction.', { cause: new Error('') }));
    expect(msg).toContain('Lace balanceUnsealedTransaction');
    expect(msg).toContain('Not enough DUST');
    expect(msg).toContain('InternalError');
    // consumed once
    expect(errorMessage(new Error('x'))).toBe('x');
  });

  it('tells the user how to unlock Lace', () => {
    const msg = errorMessage({ type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked. Please unlock the wallet first.' });
    expect(msg).toContain('Wallet is locked');
    expect(msg).toContain('Click the Lace icon');
  });

  it('reads DApp connector errors', () => {
    expect(errorMessage({ type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' })).toBe(
      'User rejected (Rejected)',
    );
  });
});
