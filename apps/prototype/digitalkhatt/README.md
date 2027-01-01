# DigitalKhatt

[Try DigitalKhatt on page 3](https://usmaanalii.github.io/personal-tools/digitalkhatt/?page=3)

Open **Technology investigations → DigitalKhatt** from the [local prototype directory](http://localhost:5173/personal-tools/) after starting [Prototype](../README.md#development). Guests use QUL 1405H. Signed-in readers use their saved reading preference.

## Compare the same page

1. Enter **3** and choose **Go**. **Strict Mushaf** fits the printed page to the available space. Pinching leaves it unchanged.
2. Select **Adaptive**. Press **+** three times to reach 130%. Words wrap onto more lines. Scroll down to continue reading the same page.
3. Select **Compare**. The printed reference stays at 100%. Pinch the adaptive pane or use the size buttons. The panes scroll independently. Select a word to keep it in view when switching modes.
4. Use the left arrow for page 4 and the right arrow to return to page 3. Refresh to reopen the same page in Strict Mushaf.

| Strict Mushaf                                          | Adaptive                                             | Compare                                                             |
| ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------- |
| ![Full printed page 3 at 100%](screenshots/strict.png) | ![Page 3 reflowed at 130%](screenshots/adaptive.png) | ![Fixed reference above the enlarged text](screenshots/compare.png) |

## Select the same word in both panes

1. Open page 3 and choose **Compare**. Tap **سَوَآءٌ** in the first line of either pane. Both panes highlight the word. The heading shows `2:6:4` (surah 2, aayah 6, word 4).
2. Pinch the adaptive pane or drag **Page width**. The selection follows the word as the lines change. Tap a different word near the bottom of the page. The other pane scrolls to show it.
3. Switch between **Strict Mushaf** and **Adaptive**. The word stays selected. Tap it again to clear it. You can also focus a word and press Enter or Space. Changing pages clears the selection.

![Page 3 with the fourth word of aayah 6 selected in both panes](screenshots/selection.png)

## Hide and reveal words

1. Open page 3 in **Compare**. Tap **سَوَآءٌ** in either pane, check the reference `2:6:4` and choose **Hide word**. Both panes leave a gap in the same passage. The accessibility cue is “Missing word”.
2. Select another word and hide it. Try changing the width, zoom and reading mode. **Reveal (2)** restores both words. If you have another word selected, tap it again to return to Reveal. Turning the page or reloading clears the exercise.
3. On page 451, try **Compare** at 60% width and 200% text size on a phone. When **إِلۡ يَاسِينَ** wraps, select either part of `37:130:3`. Both parts disappear together and each pane gives one cue.

<img src="screenshots/concealment.png" width="300" alt="The fourth word of aayah 2:6 hidden in both the printed and adaptive panes">

### What the experiment establishes

The reader tracks individual word references. For Adaptive text, the renderer shapes the entire line, then skips the selected glyphs while painting. This keeps the space for the word and its marks. The original text remains available to the layout engine. The exercise is a reading aid, not a way to keep source text secret.

Pinch slowly with a word hidden. DigitalKhatt redraws intermediate lines during the gesture. Each preview supplies the positions for its own covers and word tap targets. Check the cover while your fingers are moving and after you lift them. Tap a visible word immediately after lifting your fingers and check that the selection matches the word you tapped.

This experiment hides the occurrences you select. [Quran Questions & Recall](../quran-questions-recall/README.md#resize-a-passage-during-recall) uses the same renderer and chooses which words to cover from saved questions.

## Drag to compare page widths

1. On page 3, choose **Compare**. Drag **Page width** left to 80%. The printed lines shrink together. Adaptive text wraps onto more lines at the current zoom.
2. Switch modes or turn the page. The width stays the same. In **Adaptive** and **Compare**, **Reset** returns the adaptive text size to 100%.
3. Drag right to restore full width. With the slider focused, use the arrow keys for fine adjustments, **Home** for 60% or **End** for 100%.

![Page 3 at 80% width with Adaptive zoom at 130%](screenshots/width.png)

## Check a page with several surahs

1. Enter **604** and choose **Go**. Select **Compare** and turn the phone sideways.
2. Scroll through each pane. Check the headings and basmalas between passages. The next-page control is disabled on the final page.

![Closing page in a landscape comparison](screenshots/landscape.png)

Captures use Chromium touch emulation at 390 × 844 and 844 × 390. Physical device behaviour still needs review.

## Rendering limits

Adaptive shows grey placeholder lines until DigitalKhatt renders the first passage. Turning forward or back skips the placeholder. A full reload starts fresh. If rendering takes 10 seconds, a message lets you know you can keep waiting or choose **Strict Mushaf**.

If DigitalKhatt reports an error or the reader cannot match the words to the rendered lines, the shared reader switches to Strict Mushaf and explains why. In the DigitalKhatt experiment, choose **Strict Mushaf** to continue.

Strict Mushaf uses the shared word buttons. Adaptive places buttons over the rendered Arabic. The [package patch](word-measurements.patch) measures the glyph outlines after DigitalKhatt has stretched and spaced each line. It groups outlines by word and checks the glyph count against the line. If the counts disagree, use Strict Mushaf.

Adaptive uses the original touch position because a browser can move a click to a nearby button. At a word boundary, the reader follows the tapped stroke to see which word it joins. The highlight stays inside the touch area. If the stroke is detached or you tap blank space, the reader uses the gap midpoint. Adaptive aayah numbers remain in the reading order but don’t select words.

To check overlapping letters, open page 604 in Adaptive at 130% on a 390px-wide screen. In aayah 113:5, tap the right edge of **حَاسِدٍ** and then the tail of **شَرِّ** below it. The reference should change from `113:5:3` to `113:5:2`. Check that the first word loses its highlight.

Zoom ranges from 75% to 200%. Compare shares the Adaptive setting. Strict Mushaf uses the [existing edition renderer](../../../docs/prototype/mushaf.md). Adaptive uses the same page’s Unicode word text, adds the aayah marker to numbered endings and lets DigitalKhatt choose line breaks. Headings and basmalas stay separate. Use Strict Mushaf to check the printed layout. Adaptive lettering and diacritics have not been certified against a printed edition.

If the engine fails to load, choose **Strict Mushaf**. If page data fails, use the page retry control. The [DigitalKhatt component](https://github.com/DigitalKhatt/digitalkhatt-js/tree/main/packages/text-component) is pinned to 0.1.0-beta.1. Keep the [component, engine, font and third-party notices](../public/digitalkhatt/NOTICES.txt) together when upgrading.
