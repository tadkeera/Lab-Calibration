# Accessibility review

Stage 6 review of the accessibility of the application. The target is **WCAG 2.1
level A and AA**. The review was made on 2026-12-04 with axe-core 4.14.1 inside the
Playwright suite, against the production build.

## 1. Result

| Scope                | Scans  | Violations |
| -------------------- | ------ | ---------- |
| Desktop, light theme | 50     | 0          |
| Desktop, dark theme  | 26     | 0          |
| Phone (390 × 844)    | 17     | 0          |
| Reduced motion       | 1 test | pass       |

The automated checks cover every page, the data-entry form, the results, the main
dialogs of every entity, both languages, both themes and the phone layout. The last
line is not an axe scan: it is the test of section 6.

## 2. Method

`e2e/accessibility.e2e.ts` runs axe-core with the rule sets `wcag2a`, `wcag2aa`,
`wcag21a` and `wcag21aa`. A page is scanned in the state an operator works in: with
data, with the data-entry form open, with the results, with the dialogs open and after
their opening animation has finished (colours are final only then). Every scan is a
test: a violation fails the suite.

| What is scanned        | How                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The ten pages          | Each route in a fresh browser context                                                                                                                       |
| Data entry and results | A session with a test open, then the results of a calculated session                                                                                        |
| Dialogs                | Add instrument, edit instrument, archive, compatibility review, criterion details and approval, reference equipment form with its date picker, profile form |
| Languages              | English and Arabic (right-to-left)                                                                                                                          |
| Themes                 | Light and dark                                                                                                                                              |
| Phone                  | Dashboard, approval center, settings and the navigation drawer at 390 × 844 with touch                                                                      |

The first inventory of the whole application found 73 distinct violation signatures;
all of them were fixed. The fixes are listed in section 4.

## 3. What was checked beyond the automatic rules

| Item                   | Result                                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landmarks and headings | One `<main>` region per page, one level-1 heading per page, the navigation is a `<nav>` with an accessible name                                                                                 |
| Keyboard               | Every control is reachable with Tab; dialogs take the focus when they open and return it when they close; Escape closes a dialog and a drawer; no keyboard trap                                 |
| Focus                  | A visible focus ring on every interactive element, in both themes                                                                                                                               |
| Names                  | Every button, field, table and status tag has an accessible name; a button with an icon only has an `aria-label`; the active state of a toggle is exposed with `aria-pressed` / `aria-expanded` |
| Forms                  | Every control has a `<label>`; a required field is marked in the label and exposed with `aria-required`; the message of an error is associated with its field                                   |
| Tables                 | Header cells for every column; a wide table scrolls inside its own region                                                                                                                       |
| Colour                 | No information is conveyed by colour alone: every status is a text tag                                                                                                                          |
| Contrast               | See section 5                                                                                                                                                                                   |
| Motion                 | The operating system setting "reduce motion" is respected (section 6)                                                                                                                           |
| Reflow                 | At 390 px width there is no horizontal scrolling of the page (checked by the mobile test); wide tables scroll inside their own region                                                           |
| Right-to-left          | In Arabic the layout is mirrored, the document has `lang="ar"` and `dir="rtl"`, and numbers, codes and formulas stay left-to-right                                                              |
| Target size            | Navigation items are 42 px high and the toolbar buttons 38 × 38 px. WCAG 2.1 AA has no minimum; the 24 × 24 px of WCAG 2.2 AA is met                                                            |

## 4. Violations found and fixed

| Rule                          | What was wrong                                                                                  | Fix                                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `color-contrast`              | Secondary text, status tags and the warning colour were below 4.5:1 in one or both themes       | New theme tokens; `colorWarning` `#8a5a00` (5.93:1 on white, was 3.64:1); status tag colours for both themes; secondary text colours raised |
| `label`                       | Controls of the test-data form had no label                                                     | A `<label>` and an id for every control                                                                                                     |
| `label-content-name-mismatch` | Buttons and date-picker header buttons whose accessible name did not contain their visible text | The accessible name now starts with the visible text                                                                                        |
| `button-name`                 | Buttons with an icon only                                                                       | `aria-label`                                                                                                                                |
| `aria-allowed-attr`           | The component library put `aria-required` on the wrapper of a select, which has no role         | `ThirdPartyAriaFix` moves it to the combobox                                                                                                |
| `aria-progressbar-name`       | The progress bar had no name                                                                    | Name added                                                                                                                                  |
| `aria-required-children`      | The tab list role was on an element that also held the "more" button of an overflowing tab bar  | `ThirdPartyAriaFix` moves `role="tablist"` and `aria-orientation` to the list that holds the tabs                                           |
| Status tags as text           | Status was shown with coloured preset tags whose contrast depended on the theme                 | A `StatusTag` component with fixed colours for both themes                                                                                  |

### 4.1 The fix of the component library

Three ARIA problems come from Ant Design and cannot be corrected through props,
locale or theme tokens. `src/app/providers/ThirdPartyAriaFix.tsx` repairs them with a
`MutationObserver`:

1. `aria-required` is moved from `.ant-select` to its `input[role="combobox"]`;
2. the accessible name of the month, year and decade buttons of a date picker becomes
   "`<visible text>: <original label>`" (the original label is kept in
   `data-a11y-label`), which satisfies WCAG 2.5.3 "Label in Name";
3. `role="tablist"` and `aria-orientation` are moved from `.ant-tabs-nav` to
   `.ant-tabs-nav-list` when the bar has an overflow button.

The component never changes what is visible and stops when it is unmounted. Its unit
test (`ThirdPartyAriaFix.test.tsx`, 4 tests) proves each repair and that nothing
else is touched. It is a workaround: the problems should be reported upstream and the
workaround removed when the library is fixed.

## 5. Contrast

The minimum is 4.5:1 for text and 3:1 for large text and for the parts of a control
that identify it (WCAG 1.4.3 and 1.4.11).

| Element                 | Light theme                                  | Dark theme                                                |
| ----------------------- | -------------------------------------------- | --------------------------------------------------------- |
| Primary colour          | `#2f6f6b`                                    | `#5fb3ac` (base `#549b95` 5.93:1, hover `#79aea8` 7.69:1) |
| Warning                 | `#8a5a00` (5.93:1 on white)                  | `#c18f34`                                                 |
| Error                   | —                                            | `#ff6b66` (base `#dc5e5a` 5.28:1, hover `#e88983` 7.61:1) |
| Success                 | —                                            | `#5aa25d`                                                 |
| Link                    | —                                            | `#6caaa4`                                                 |
| Secondary text          | `#5a667d` on the light surfaces: 4.92–5.78:1 | `#aab4c8` on the dark surfaces: 7.77–9.18:1               |
| Text on the dark header | white on `#0e1424`, alpha ≥ 0.46 (4.65:1)    | —                                                         |
| Status tags             | 5.43–5.72:1                                  | 7.26–8.24:1                                               |

In the dark theme the accents are bright, so what is placed on them — the text of a
primary button, of a step, of a date-picker cell and of the active page number — is the
dark ink `#0a0f1a` and not white.

## 6. Reduced motion

`src/styles/global.css` contains:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

An operator who asked the operating system to reduce motion sees no opening animation
of a dialog or a drawer, no transition and no smooth scrolling.

The test "the reduced-motion setting removes transitions and animations" proves it: with
the default setting at least one element of the page has a transition longer than 50 ms;
with the emulated setting every element of the page has a transition and an animation of
at most 0.01 ms. The test emulates the setting for its own page only, so the other tests
keep the default behaviour they rely on.

## 7. Known limits

- **The PDF is an image.** Its text is not selectable and cannot be read by a screen
  reader. The on-screen document and the print stylesheet are the accessible versions;
  the session exports (CSV) carry the same data in text form.
- **The QR code** of a certificate has the alternative text "QR code" and a caption
  that describes what it contains.
- **Automated checks are not a complete audit.** They find only part of the problems
  that a manual audit finds. The review did not include a test with a real screen
  reader (NVDA, JAWS, VoiceOver) or with real users.
- **The keyboard support of the date picker** is the one of the component library and
  was not audited in detail. A date can always be typed.
- **No "skip to content" link.** The navigation has ten items and comes after the
  header; a skip link would be an improvement for keyboard users.
- **Zoom.** The layout was checked at 390 px width, not at 200 % browser zoom.
- **Arabic typography.** The interface uses IBM Plex Sans Arabic and Noto Kufi Arabic;
  the line height was increased for Arabic. The Arabic wording was not reviewed by a
  native speaker as part of this review.
- **The end-to-end tests are written in English.** The Arabic interface is scanned by
  axe in the accessibility tests, but the functional tests run in English.

## 8. How to run the checks

```bash
npm run test:e2e -- e2e/accessibility.e2e.ts
```

The suite builds and serves the application and fails on the first violation, with
the rule, its impact and the elements concerned.

To check a single page by hand, open it in the browser and run the axe DevTools
extension, or evaluate `axe.run()` in the console with the axe-core script loaded.
