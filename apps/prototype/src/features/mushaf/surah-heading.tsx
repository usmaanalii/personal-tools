import { useEffect, useState } from 'react'
import type { MushafLine, MushafSource } from './mushaf-source'

function FloralPanel() {
  return (
    <>
      <path d="M286 9H97Q86 20 69 18T39 10Q20 8 9 23V73Q20 88 39 86T69 78Q86 76 97 87H286" />

      <path d="M294 9C270 9 280 24 260 28C240 32 249 43 239 48C249 53 240 64 260 68C280 72 270 87 294 87" />

      <path d="M269 10Q257 18 240 14Q212 3 183 15Q168 21 151 12Q141 27 128 28Q110 30 104 48Q110 66 128 68Q141 69 151 84Q168 75 183 81Q212 93 240 82Q257 78 269 86" />

      <ellipse cx="201" cy="48" rx="36" ry="29" />

      <path d="M201 14Q171 13 157 40L150 48L157 56Q171 83 201 82M201 14Q231 13 245 40L252 48L245 56Q231 83 201 82" />

      {['', 'translate(0 96) scale(1 -1)'].map((transform) => (
        <g key={transform} transform={transform}>
          <path d="M12 48C26 22 46 19 62 39S96 54 98 35C100 16 126 13 131 26S116 43 117 32" />

          <path
            d="M16 48C34 58 54 34 43 30C31 25 22 39 16 48ZM59 38Q41 26 53 20Q61 19 59 38ZM95 40Q96 19 85 24Q78 30 95 40ZM107 43Q99 24 113 25Q118 26 107 43Z"
            fill="currentColor"
          />

          <path
            d="M18 23Q28 10 45 17Q31 17 22 29ZM124 46Q141 25 158 26Q151 43 124 46ZM135 14Q150 14 141 24Z"
            fill="currentColor"
          />

          <path d="M57 48Q73 43 69 35Q63 18 77 21Q90 24 82 36Q78 44 94 48M115 48Q139 47 148 36" />
        </g>
      ))}

      <path d="M75 30Q80 43 92 48Q80 53 75 66Q70 53 58 48Q70 43 75 30Z" />

      <path d="M75 39L83 48L75 57L67 48Z" fill="currentColor" />
    </>
  )
}

function getTitleGlyph(edition: MushafSource['edition'], surah: number) {
  const code = surah.toString().padStart(3, '0')

  switch (edition) {
    case 'qul-1405h':
      return `surah${code}\ue000`
    case 'qul-1421h':
      return `surah${code}`
    case 'foundation-1441h':
      return `${code} surah`
  }
}

export function SurahHeading({
  line,
  edition,
}: {
  readonly line: Extract<MushafLine, { type: 'surah_name' }>
  readonly edition: MushafSource['edition']
}) {
  const family = {
    'qul-1405h': 'QulTitleV1',
    'qul-1421h': 'QulTitleV2',
    'foundation-1441h': 'FoundationTitle',
  }[edition]
  const [loaded, setLoaded] = useState<string>()

  useEffect(() => {
    if (!line.surah || !document.fonts?.load) return

    void document.fonts
      .load(`1em ${family}`)
      .then((faces) => {
        if (faces.length) setLoaded(family)
      })
      .catch(() => setLoaded(undefined))
  }, [family, line.surah])

  return (
    <h2
      aria-label={line.text}
      className="relative m-0 flex h-[90%] max-h-[10cqi] w-full items-center justify-center self-center whitespace-nowrap font-[family-name:Amiri,serif] text-[4.4cqi] leading-none font-normal group-data-[opening=true]/qul:h-[96%] group-data-[opening=true]/qul:text-[3.7cqi]"
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full"
        viewBox="0 0 1000 96"
        preserveAspectRatio="none"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <rect x="2" y="2" width="996" height="92" strokeWidth="4" />

        <path d="M286 9H714M286 87H714" />

        <FloralPanel />

        <g transform="translate(1000 0) scale(-1 1)">
          <FloralPanel />
        </g>
      </svg>

      {line.surah && loaded === family ? (
        <span
          aria-hidden="true"
          dir="ltr"
          style={{ fontFamily: family }}
          className={
            edition === 'qul-1405h'
              ? 'translate-y-[0.14em] text-[1.4em]'
              : 'text-[1.5em]'
          }
        >
          {getTitleGlyph(edition, line.surah)}
        </span>
      ) : (
        <span className="translate-y-[0.18em]">{line.text}</span>
      )}
    </h2>
  )
}
