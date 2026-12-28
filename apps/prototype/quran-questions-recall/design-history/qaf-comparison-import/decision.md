# Confirm a comparison in the Library

The [hybrid handoff](https://github.com/usmaanalii/personal-tools/issues/257) extends Recall in Place. The existing capture editor lets a learner change a summary before saving. For a comparison, editing the JSON clears the preview so the learner always confirms the wording that passed verification.

[Comparison Import](?path=/story/quran-questions-recall--comparison-import) shows one short answer and the first pair of excerpts. Stacking the Arabic below each reference leaves room for marks at 320 px. [Comparison Evidence](?path=/story/quran-questions-recall--comparison-evidence) keeps the other contrasts, recall wording, details and sources in separate disclosures. The Library uses the existing panel and body type. The [adjacent Mushaf view](https://github.com/usmaanalii/personal-tools/issues/259) and [in-place concealment](https://github.com/usmaanalii/personal-tools/issues/260) follow separately.

{{evidence: preview, expanded}}

On the local preview build, Chromium at 320, 390 and 1440 px showed both QUL 1405H links after reload. Each opened word 11 on its own page. The Arabic and reference labels stayed in reading order. Keyboard focus reached the question heading and Enter opened More differences. The comparison controls measured at least 44 px high. The browser used a synthetic session and intercepted question requests. The accessibility tree and axe checks cover browser output only. Screen reader speech and physical iPhone behaviour remain unverified.
