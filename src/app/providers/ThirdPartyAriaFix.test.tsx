import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThirdPartyAriaFix } from './ThirdPartyAriaFix';

describe('ThirdPartyAriaFix', () => {
  it('moves aria-required from the wrapper of a select to its combobox', () => {
    const { container } = render(
      <>
        <ThirdPartyAriaFix />
        <div className="ant-select" aria-required="true">
          <input role="combobox" />
        </div>
      </>,
    );
    const wrapper = container.querySelector('.ant-select');
    const input = container.querySelector('input');
    expect(wrapper).not.toHaveAttribute('aria-required');
    expect(input).toHaveAttribute('aria-required', 'true');
  });

  it('keeps the accessible name of a date-picker button in step with its text', async () => {
    const { container } = render(
      <>
        <ThirdPartyAriaFix />
        <button type="button" className="ant-picker-month-btn" aria-label="Choose a month">
          Dec
        </button>
      </>,
    );
    const button = container.querySelector('button');
    expect(button).toHaveAttribute('aria-label', 'Dec: Choose a month');

    button!.textContent = 'Jan';
    await waitFor(() => expect(button).toHaveAttribute('aria-label', 'Jan: Choose a month'));
  });

  it('moves the tab list role away from the button of the hidden tabs', () => {
    const { container } = render(
      <>
        <ThirdPartyAriaFix />
        <div className="ant-tabs-nav" role="tablist" aria-orientation="horizontal">
          <div className="ant-tabs-nav-wrap">
            <div className="ant-tabs-nav-list">
              <div className="ant-tabs-tab">
                <div role="tab" aria-selected="true">
                  General
                </div>
              </div>
            </div>
          </div>
          <div className="ant-tabs-nav-operations">
            <button type="button" className="ant-tabs-nav-more" aria-controls="more-popup" />
          </div>
        </div>
      </>,
    );
    const nav = container.querySelector('.ant-tabs-nav');
    const list = container.querySelector('.ant-tabs-nav-list');
    expect(nav).not.toHaveAttribute('role');
    expect(nav).not.toHaveAttribute('aria-orientation');
    expect(list).toHaveAttribute('role', 'tablist');
    expect(list).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('repairs elements that are added after it has mounted', async () => {
    const { container } = render(<ThirdPartyAriaFix />);
    const wrapper = document.createElement('div');
    wrapper.className = 'ant-select';
    wrapper.setAttribute('aria-required', 'true');
    wrapper.innerHTML = '<input role="combobox">';
    container.append(wrapper);

    await waitFor(() =>
      expect(wrapper.querySelector('input')).toHaveAttribute('aria-required', 'true'),
    );
    expect(wrapper).not.toHaveAttribute('aria-required');
  });
});
