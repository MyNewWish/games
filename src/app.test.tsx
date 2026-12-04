import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './app';

describe('store app shell', () => {
  it('shows the store heading and an empty state when no games are registered', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Games' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No games yet. Check back soon!'),
    ).toBeInTheDocument();
  });
});
