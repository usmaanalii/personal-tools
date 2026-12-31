When I request a Study Library export of related Quranic phrases (المتشابهات اللفظية), return one valid JSON object only. Use Arabic for the question, explanation, prompt and reveal. Keep related forms in one entry. Use this v2 shape and replace the example content with verified wording.

```json
{
  "version": 2,
  "type": "occurrences",
  "question": "ما الفرق بين الخطابين في الإسراء ٦٨ و٧٥؟",
  "answer": "الخطاب في الأولى للجمع وفي الثانية للمفرد.",
  "recall": {
    "prompt": "كيف تختم آيتي البرّ والضِّعفَين؟",
    "reveal": "ثم لا تجدوا لكم وكيلا، ثم لا تجد لك علينا نصيرا."
  },
  "data": {
    "queries": ["ثم لا تجدوا", "ثم لا تجد"],
    "from": "17:68",
    "to": "17:75",
    "coverage": "examples",
    "matches": [
      { "ref": "17:68", "context": "ثم لا تجدوا لكم وكيلا" },
      { "ref": "17:75", "context": "ثم لا تجد لك علينا نصيرا" }
    ]
  },
  "details": [],
  "sources": [],
  "qafWorks": []
}
```

- Use exactly one field in data. For one phrase use "query": "ثم لا تجدوا". For alternatives use "queries" with at least two distinct Arabic phrases. Never join phrases with slashes, include punctuation, or shorten them to a shared prefix. Keep the words that distinguish each form. Avoid alternatives that overlap on the same words.
- Use inclusive chapter:aayah references with Western digits. Give one match per intended position. Copy consecutive whole Arabic words from that aayah in printed spelling. Each context must occur once and contain exactly one matching phrase. Vowel marks are optional. Do not put any target words or answers in the recall prompt.
- Use "examples" for one or more selected positions. Use "complete" only after checking every aayah from start to end for every alternative. Include every match, or an empty list only for a verified zero. If you cannot verify a quotation, ask for the source text before exporting.
- Keep question, answer, recall.prompt and recall.reveal on single lines within 280, 140, 100 and 140 characters respectively. Include all three arrays. Each detail has title, text (up to 600 characters) and sourceNumbers (one-based citation numbers). Each source has label and locator. Use Qaf and list only works actually consulted in qafWorks. Leave unsupported citations and works out. Never invent evidence.
