import { useEffect } from 'react';

const PICKER_BUTTONS = '.ant-picker-year-btn, .ant-picker-month-btn, .ant-picker-decade-btn';
const REQUIRED_SELECT = '.ant-select[aria-required]';
const TAB_NAV = '.ant-tabs-nav[role="tablist"]';

/**
 * Moves `aria-required` from the wrapper of a select to its combobox input.
 *
 * Ant Design adds the attribute to the child of a required `<Form.Item>`. A select
 * puts it on its wrapper, which has no role, and ARIA does not allow the attribute
 * there. The input with the combobox role is the element that must expose it.
 */
function fixSelect(wrapper: Element): void {
  const input = wrapper.querySelector('input[role="combobox"]');
  if (!input) return;
  input.setAttribute('aria-required', wrapper.getAttribute('aria-required') ?? 'true');
  wrapper.removeAttribute('aria-required');
}

/**
 * Makes the accessible name of a date-picker header button contain its visible text.
 *
 * The buttons are labelled "Choose a month" and "Choose a year" while they show
 * "Dec" and "2026". WCAG 2.5.3 (Label in Name) requires the visible text to be part
 * of the accessible name, so that a voice-control user can say what is on screen.
 */
function fixPickerButton(button: Element): void {
  const text = button.textContent?.trim();
  if (!text) return;
  // The visible text changes with the displayed month or year; the original label
  // is therefore remembered instead of being read from the current attribute.
  const original = button.getAttribute('data-a11y-label') ?? button.getAttribute('aria-label');
  if (!original) return;
  const label = `${text}: ${original}`;
  if (button.getAttribute('aria-label') === label) return;
  button.setAttribute('data-a11y-label', original);
  button.setAttribute('aria-label', label);
}

/**
 * Keeps the "more" button of an overflowing tab bar outside the tab list.
 *
 * Ant Design puts `role="tablist"` on the whole navigation of the tabs, which also
 * holds the button that opens the list of hidden tabs. A tab list may only own tabs,
 * so the role is moved to the element that really holds them.
 */
function fixTabList(nav: Element): void {
  if (!nav.querySelector(':scope > .ant-tabs-nav-operations')) return;
  const list = nav.querySelector('.ant-tabs-nav-list');
  if (!list || list.getAttribute('role') === 'tablist') return;
  for (const name of ['role', 'aria-orientation']) {
    const value = nav.getAttribute(name);
    if (value === null) continue;
    list.setAttribute(name, value);
    nav.removeAttribute(name);
  }
}

function fix(root: Element): void {
  if (root.matches(REQUIRED_SELECT)) fixSelect(root);
  if (root.matches(PICKER_BUTTONS)) fixPickerButton(root);
  if (root.matches(TAB_NAV)) fixTabList(root);
  root.querySelectorAll(REQUIRED_SELECT).forEach(fixSelect);
  root.querySelectorAll(PICKER_BUTTONS).forEach(fixPickerButton);
  root.querySelectorAll(TAB_NAV).forEach(fixTabList);
}

/**
 * Repairs three ARIA problems of Ant Design that cannot be corrected through props,
 * locale or theme tokens. It never changes what is visible: it only moves attributes
 * and extends accessible names, and it stops when the component is unmounted.
 */
export function ThirdPartyAriaFix() {
  useEffect(() => {
    fix(document.body);

    const observer = new MutationObserver((records) => {
      const roots = new Set<Node>();
      for (const record of records) {
        roots.add(
          record.type === 'characterData'
            ? (record.target.parentNode ?? record.target)
            : record.target,
        );
        record.addedNodes.forEach((node) => roots.add(node));
      }
      roots.forEach((root) => {
        if (root instanceof Element) fix(root);
      });
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-label', 'aria-required'],
    });

    return () => observer.disconnect();
  }, []);

  return null;
}
