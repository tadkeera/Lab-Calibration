import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/core/i18n';
import { OfficialHeader } from '@/components/branding/OfficialHeader';
import { ORGANIZATION } from '@/core/config/organization';

describe('OfficialHeader', () => {
  it('renders the four official English lines', () => {
    render(<OfficialHeader />);
    const english = screen.getByTestId('official-header-en');
    expect(english).toHaveAttribute('dir', 'ltr');
    for (const line of ORGANIZATION.letterhead.en) {
      expect(english).toHaveTextContent(line);
    }
  });

  it('renders the four official Arabic lines', () => {
    render(<OfficialHeader />);
    const arabic = screen.getByTestId('official-header-ar');
    expect(arabic).toHaveAttribute('dir', 'rtl');
    expect(arabic).toHaveAttribute('lang', 'ar');
    for (const line of ORGANIZATION.letterhead.ar) {
      expect(arabic).toHaveTextContent(line);
    }
  });

  it('renders the emblem and the navy band', () => {
    render(<OfficialHeader toolbar={<span>toolbar</span>} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(screen.getByTestId('official-header-bar')).toHaveTextContent('toolbar');
  });

  it('supports the full letterhead variant used on certificates', () => {
    render(<OfficialHeader variant="full" />);
    expect(screen.getByTestId('official-header')).toHaveAttribute('data-variant', 'full');
  });
});
