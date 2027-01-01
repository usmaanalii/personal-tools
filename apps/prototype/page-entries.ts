export function getPageEntries(includePolicies: boolean) {
  return {
    main: 'index.html',
    ...(includePolicies && {
      privacy: 'privacy/index.html',
      terms: 'terms/index.html',
    }),
    hifzRevisionPlanner: 'hifz-revision-planner/index.html',
    recitationTrial: 'recitation-trial/index.html',
    recitationLibrary: 'recitation-library/index.html',
    quranQuestionsRecall: 'quran-questions-recall/index.html',
    mushafReader: 'mushaf-reader/index.html',
    digitalkhatt: 'digitalkhatt/index.html',
    quranComContentExplorer: 'quran-com-content-explorer/index.html',
    qulResourceBrowser: 'qul-resource-browser/index.html',
    tilawaLab: 'tilawa-lab/index.html',
    hifdhCompanion: 'hifdh-companion/index.html',
    quranTranslationGrammar: 'quran-translation-grammar/index.html',
    signIn: 'sign-in/index.html',
    profile: 'profile/index.html',
    quranVocabularyLibrary: 'quran-vocabulary-tracker/library/index.html',
    quranVocabularySurahs: 'quran-vocabulary-tracker/surahs/index.html',
    quranVocabularySearch: 'quran-vocabulary-tracker/search/index.html',
    quranVocabulary: 'quran-vocabulary-tracker/index.html',
    quranWordRootCoverage: 'quran-word-root-coverage/index.html',
  }
}
