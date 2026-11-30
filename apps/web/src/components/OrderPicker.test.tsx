// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PublicCard } from '@cv/shared';
import { OrderPicker } from './OrderPicker';

afterEach(cleanup);

const card = {
  id: 'c1',
  kind: 'order',
  rows: [{ text: 'alpha' }, { text: 'bravo' }, { text: 'charlie' }],
} as unknown as PublicCard;

describe('OrderPicker', () => {
  it('tap places items in the next free slot and lock-in sends that order', () => {
    const onSubmit = vi.fn();
    render(<OrderPicker card={card} locked={false} onSubmit={onSubmit} />);
    const lock = screen.getByTestId('lock-order');
    expect((lock as HTMLButtonElement).disabled).toBe(true);

    // Tap charlie, then alpha, then bravo: ranked 1st, 2nd, 3rd.
    fireEvent.click(screen.getByText('charlie'));
    fireEvent.click(screen.getByText('alpha'));
    fireEvent.click(screen.getByText('bravo'));
    expect((lock as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(lock);
    expect(onSubmit).toHaveBeenCalledWith([2, 0, 1]);
  });

  it('tapping a placed item sends it back to the tray', () => {
    render(<OrderPicker card={card} locked={false} onSubmit={() => {}} />);
    fireEvent.click(screen.getByText('alpha'));
    expect(screen.getAllByTestId('placed-item')).toHaveLength(1);
    fireEvent.click(screen.getByText('alpha'));
    expect(screen.queryAllByTestId('placed-item')).toHaveLength(0);
    expect(screen.getAllByTestId('order-item')).toHaveLength(3);
  });
});
