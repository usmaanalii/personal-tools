# Compact page menu

The old header took 56 CSS pixels above the page even when closed. Opening it moved the content and left the links competing with the trigger for width.

## Owner decision

On [25 December 2026](https://github.com/usmaanalii/personal-tools/issues/239), the owner chose a hamburger beside the title or first page control. Keep Menu visible when it fits. A short modal sheet spans the phone screen. A narrow popover would obscure the phone heading, so reserve the anchored popover for wide screens. The host page owns the type, spacing and colours. Search uses sage and Geist. Recitation Book uses ivory paper and navy slab type.

The owner chose floating trays for Quran Vocabulary. A tap in the margin toggles both trays. Word taps still open word study. Keyboard users can reach Show controls directly. The other readers keep their own control slots.

## Implementation

Try [closed](?path=/story/prototype-page-menu--closed), [guest](?path=/story/prototype-page-menu--guest), [profile](?path=/story/prototype-page-menu--profile), [session loading](?path=/story/prototype-page-menu--loading), [desktop](?path=/story/prototype-page-menu--desktop) and [reader controls](?path=/story/prototypes-quran-vocabulary-tracker-focused-reader--controls-open). The examples use synthetic sessions. The ledger keeps the sample calendar and the reader uses the existing page picker and search.

## Verification

The local Chromium captures show an empty search form, a sample ledger with a synthetic profile, the desktop popover and both reader states. The images remain outside the repository pending approval.

At 320, 390 and 430 CSS pixels wide, the top of Back to reader stayed at 32px and the ledger title stayed at 22px, rounded to the nearest pixel. Hiding the trigger and opening the menu each produced a 0px shift. The 1280px popover measured 288px wide. On pages 19 and 320, every word kept its coordinates across both tray transitions at 320 × 568, 390 × 844 and 844 × 390. Landscape reading remains vertically scrollable.

Approval covers the design. Release and verification remain separate. The three private reference boards still need local import and comparison. Committing the images and displaying them publicly each need owner permission.
