# Mushaf account controls

These design references use page 19 from the bundled Tarteel / QUL 1421H edition. They were captured from the built Prototype in Chromium emulation. The page uses the source glyphs, font and canonical lines.

## Portrait at 390 × 700

The top controls start hidden. The page margin shows **Show page controls**. Tapping the background reveals the account toolbar, source selector and page navigation together. The reading surface keeps its size and position.

| Reading                                                                                              | Controls revealed                                                                                         |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![Page 19 with the toolbar hidden and Show page controls in the bottom margin](reading-portrait.png) | ![The same page with the account toolbar, source selector and navigation overlaid](controls-portrait.png) |

## Landscape at 844 × 390

The source selector and page navigation sit side by side. The toolbar overlays the same page and leaves the lower part accessible for reading and swiping.

![Page 19 in landscape with the source selector on the left and page navigation on the right](controls-landscape.png)

## Account screens

Both apps use the approved compact top-toolbar direction and shared light tokens. The guest page puts the existing Google artwork above the labelled email form and a return link. Profile shows the current identity, sign-out and an enabled deletion action. The Profile link adds the reader’s initial. The reader uses a temporary overlay, with a compact landscape arrangement and a visible keyboard dismissal action. Only reader and account controls are in the design scope. The tools already on the home page keep their existing layouts. [Issue #138](https://github.com/usmaanalii/personal-tools/issues/138)
