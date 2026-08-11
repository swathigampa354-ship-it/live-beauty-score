// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import App from '../App';

describe('<App />', () => {
  it('renders the landing screen with both entry modes', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /live‑beauty‑score/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start live camera/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /watch demo reel/i })).toBeInTheDocument();
  });
});
