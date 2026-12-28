# Comparing fixed and adaptive reading

Proposed on 28 December 2026 against `5e8c652`. The owner chose A with C’s comparison view in chat. This investigation is local and has no tracking issue.

## First round

Imagegen produced this 1536 × 1024 board from the request to compare pinch resizing with printed Mushaf layout. The phone target is 390 × 844. The Arabic is illustrative sample text. Only the rendered prototype can demonstrate Quran typography.

- **A** keeps both modes visible above one page. It takes two rows of controls but makes it easy to compare the same passage.
- **B** puts sizing near the thumb and leaves more height for reading. Changing modes requires opening a menu.
- **C** shows the two layouts together. Each pane has less room and would need its own scrolling behaviour.

The proposed interaction keeps the page when switching modes. Strict mode magnifies the existing edition. Adaptive mode sends the page's Arabic text to DigitalKhatt and allows line breaks to move. Both need visible size controls for readers who cannot pinch.

## Second round

The owner approved the combined mockup in this chat on 28 December 2026. Compare keeps the printed page at 100% while the reader resizes the adaptive text below it. The mode switch and navigation stay in place.

Imagegen drew both boards using illustrative Arabic prose. Impeccable 4.13.16’s Read guidance informed the emphasis on the page. Its `scripts/impeccable context` command requested a target, so the Prototype files were inspected directly. UI UX Pro Max’s `search.py` ran a design-system search for mobile reading and a UX search for pinch zoom.

## Local implementation

The [mobile guide](../../README.md) shows all three modes. The implementation uses the suite’s Menu, heading type and page field. On short landscape screens the two panes sit side by side. The first review caught clipping below the last printed line and heavy borders. The revised strict page fits at 390 × 844. Both panes support keyboard scrolling. The comparison check measures the printed width before and after switching modes.

The local Storybook examples are under Prototypes → DigitalKhatt. The mockups remain private. This work has no issue or public decision permalink.

## Technical evidence

The isolated Vite check used `@digitalkhatt/text-component@0.1.0-beta.1` with QUL 1405H text from pages 1, 3, 22 and 604. In Chromium and WebKit at a 374 CSS pixel text width, page 3 produced 15 lines at 24px and 24 lines at 36px. The engine's lines retained the source text after whitespace removal. This check did not assess individual glyphs, phone gestures or reading position.

The text conversion check compared each page's ordered words and numbered endings with its source tokens across both bundled QUL editions. It found no differences. The [edition pairing rules](../../../../../docs/architecture/quran-resource-sources.md) still apply to strict mode.
