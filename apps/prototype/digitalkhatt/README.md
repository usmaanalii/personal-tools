# DigitalKhatt

[Try DigitalKhatt on page 3](https://usmaanalii.github.io/personal-tools/digitalkhatt/?page=3)

Open **Technology investigations → DigitalKhatt** from the [local prototype directory](http://localhost:5173/personal-tools/) after starting [Prototype](../README.md#development). Guests use QUL 1405H. Signed-in readers use their saved reading preference.

## Compare the same page

1. Enter **3** and choose **Go**. In **Strict Mushaf**, pinch out or use **+** to enlarge the whole printed page. Pan to see the edges. **Reset** returns to 100%.
2. Select **Adaptive**. Press **+** three times to reach 130%. Words wrap onto more lines. Scroll down to continue reading the same page.
3. Select **Compare**. The printed reference stays at 100%. Pinch the adaptive pane or use the size buttons. The panes scroll independently. Switching modes keeps the page number, not a precise word position.
4. Use the left arrow for page 4 and the right arrow to return to page 3. Refresh to reopen the same page in Strict Mushaf.

| Strict Mushaf                                          | Adaptive                                             | Compare                                                             |
| ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------- |
| ![Full printed page 3 at 100%](screenshots/strict.png) | ![Page 3 reflowed at 130%](screenshots/adaptive.png) | ![Fixed reference above the enlarged text](screenshots/compare.png) |

## Drag to compare page widths

1. On page 3, choose **Compare**. Drag **Page width** left to 80%. The printed lines shrink together. Adaptive text wraps onto more lines at the current zoom.
2. Switch modes or turn the page. The width stays the same. **Reset** changes only the active zoom.
3. Drag right to restore full width. With the slider focused, use the arrow keys for fine adjustments, **Home** for 60% or **End** for 100%.

![Page 3 at 80% width with Adaptive zoom at 130%](screenshots/width.png)

## Check a page with several surahs

1. Enter **604** and choose **Go**. Select **Compare** and turn the phone sideways.
2. Scroll through each pane. Check the headings and basmalas between passages. The next-page control is disabled on the final page.

![Closing page in a landscape comparison](screenshots/landscape.png)

Captures use Chromium touch emulation at 390 × 844 and 844 × 390. Physical device behaviour still needs review.

## Rendering limits

Zoom ranges from 75% to 200%. Compare shares the Adaptive setting. Strict Mushaf uses the [existing edition renderer](../../../docs/prototype/mushaf.md). Adaptive uses the same page’s Unicode word text, adds the aayah marker to numbered endings and lets DigitalKhatt choose line breaks. Headings and basmalas stay separate. Use Strict Mushaf to check the printed layout. Adaptive lettering and diacritics have not been certified against a printed edition.

If the engine fails to load, choose **Strict Mushaf**. If page data fails, use the page retry control. The [DigitalKhatt component](https://github.com/DigitalKhatt/digitalkhatt-js/tree/main/packages/text-component) is pinned to 0.1.0-beta.1. Keep the [component, engine, font and third-party notices](../public/digitalkhatt/NOTICES.txt) together when upgrading.
