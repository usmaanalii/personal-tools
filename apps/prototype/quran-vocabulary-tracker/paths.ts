const base = import.meta.env.BASE_URL

export const vocabularyReaderPath = `${base}quran-vocabulary-tracker/`
export const vocabularyLibraryPath = `${vocabularyReaderPath}library/`
export const vocabularySurahsPath = `${vocabularyReaderPath}surahs/`
export const vocabularySearchPath = `${vocabularyReaderPath}search/`

export const vocabularyLibrarySearchKeys = [
  'q',
  'surah',
  'sort',
  'group',
  'grammar',
  'matching',
  'root',
]
