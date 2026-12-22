// src/pages/TwoSidedPllQuizPage.jsx
// Quiz 2-Sided PLL Recognition (sans Smart-Cube).
// Aucun temps n'est enregistré en IndexedDB ni dans les fiches CFOP (strictement session en mémoire).
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, Filter, Sparkles } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { TwoSidedPllCube3D } from '../components/algos/TwoSidedPllCube3D';
import { useLearnedAlgosStore } from '../store/useLearnedAlgosStore';
import {
  filterQuizCases,
  getQuizFamilies
} from '../utils/smartCube/quizCaseCatalog';
import { findMethodByKey, paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

const AUF_OPTIONS = ['', 'U', 'U2', "U'"];
const Y_OPTIONS = ['', 'y', 'y2', "y'"];

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function TwoSidedPllQuizPage() {
  const { t } = useTranslation();
  useSeo('twoSidedPllQuiz');

  const cfopMethod = findMethodByKey('cfop3x3');
  const learnedIds = useLearnedAlgosStore(state => state.learnedIds);
  const pllFamilies = useMemo(() => getQuizFamilies('PLL'), []);

  // Filtres
  const [preset, setPreset] = useState(null); // null | '2look-pll'
  const [masteryFilter, setMasteryFilter] = useState('all'); // 'all' | 'mastered' | 'unmastered'
  const [selectedFamilies, setSelectedFamilies] = useState([]);
  const [showFilters, setShowFilters] = useState(false);

  // Mode de réponse : QCM (4 choix) ou Grille complète
  const [answerMode, setAnswerMode] = useState('mcq'); // 'mcq' | 'grid'
  const [gridQuery, setGridQuery] = useState('');

  const filteredCases = useMemo(
    () =>
      filterQuizCases({
        categoryMode: 'PLL',
        masteryFilter,
        selectedFamilies,
        preset,
        learnedIds
      }),
    [masteryFilter, selectedFamilies, preset, learnedIds]
  );

  // État session (en mémoire uniquement — aucune persistance IndexedDB)
  const [currentCase, setCurrentCase] = useState(null);
  const [orientation, setOrientation] = useState({ preAuf: '', postAuf: '', yRot: '' });
  const [mcqOptions, setMcqOptions] = useState([]);
  const [selectedAnswerId, setSelectedAnswerId] = useState(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const lastCaseIdRef = useRef(null);

  const allPllPool = useMemo(() => filterQuizCases({ categoryMode: 'PLL' }), []);

  const nextQuestion = useCallback((pool) => {
    if (!pool || pool.length === 0) {
      setCurrentCase(null);
      setMcqOptions([]);
      setHasAnswered(false);
      setSelectedAnswerId(null);
      return;
    }

    const candidates = pool.length > 1
      ? pool.filter(c => c.id !== lastCaseIdRef.current)
      : pool;
    const chosen = pickRandom(candidates);
    lastCaseIdRef.current = chosen.id;

    // 4 choix pour le mode QCM (complète depuis l'ensemble des PLL si le filtre contient < 4 cas)
    const distractors = shuffle(
      allPllPool.filter(c => c.id !== chosen.id)
    ).slice(0, 3);
    const options = shuffle([chosen, ...distractors]);

    setCurrentCase(chosen);
    setOrientation({
      preAuf: pickRandom(AUF_OPTIONS),
      postAuf: pickRandom(AUF_OPTIONS),
      yRot: pickRandom(Y_OPTIONS)
    });
    setMcqOptions(options);
    setSelectedAnswerId(null);
    setHasAnswered(false);
    setGridQuery('');
  }, [allPllPool, setGridQuery]);

  useEffect(() => {
    nextQuestion(filteredCases);
  }, [filteredCases, nextQuestion]);

  const handleAnswer = useCallback((caseId) => {
    if (hasAnswered || !currentCase) return;
    setSelectedAnswerId(caseId);
    setHasAnswered(true);
    setAnsweredCount(prev => prev + 1);

    if (caseId === currentCase.id) {
      setScore(prev => prev + 1);
      setStreak(prev => {
        const next = prev + 1;
        setBestStreak(best => Math.max(best, next));
        return next;
      });
    } else {
      setStreak(0);
    }
  }, [currentCase, hasAnswered]);

  const toggleFamily = (group) => {
    setPreset(null);
    setSelectedFamilies(prev =>
      prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
    );
  };

  const gridFilteredCases = useMemo(() => {
    const q = gridQuery.trim().toLowerCase();
    if (!q) return filteredCases;
    return filteredCases.filter(c => c.name.toLowerCase().includes(q));
  }, [filteredCases, gridQuery]);

  // Raccourcis clavier (1-4 en QCM, Espace/Entrée pour suivant)
  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (hasAnswered) {
        if (!isInput && (e.code === 'Space' || e.key === 'Enter')) {
          e.preventDefault();
          nextQuestion(filteredCases);
        }
        return;
      }

      if (answerMode === 'mcq' && !isInput) {
        const num = parseInt(e.key, 10);
        if (num >= 1 && num <= mcqOptions.length) {
          e.preventDefault();
          handleAnswer(mcqOptions[num - 1].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [answerMode, filteredCases, handleAnswer, hasAnswered, mcqOptions, nextQuestion]);

  const accuracy = answeredCount > 0 ? Math.round((score / answeredCount) * 100) : 0;

  return (
    <div className="min-h-[100dvh] w-full bg-[#1b2023] text-[#f0f1ed] flex flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 min-h-14 py-2 bg-[#202629] border-b border-[#394144]">
        <div className="flex items-center gap-2.5 min-w-0">
          <BackButton
            to={paths.method(cfopMethod, 'pll')}
            label={t('twoSidedPll.backToPll', 'PLL')}
          />
          <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
            {t('twoSidedPll.title', 'Quiz 2-Sided PLL')}
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-[#41494c] bg-[#252b2e] overflow-hidden text-xs font-bold">
            <button
              type="button"
              onClick={() => setAnswerMode('mcq')}
              className={`min-h-9 px-3 cursor-pointer ${
                answerMode === 'mcq' ? 'bg-[#9eb5aa] text-[#1b2023]' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('twoSidedPll.modeMcq', 'QCM (4)')}
            </button>
            <button
              type="button"
              onClick={() => setAnswerMode('grid')}
              className={`min-h-9 px-3 border-l border-[#41494c] cursor-pointer ${
                answerMode === 'grid' ? 'bg-[#9eb5aa] text-[#1b2023]' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('twoSidedPll.modeGrid', 'Grille')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(v => !v)}
            className={`min-h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
              showFilters
                ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                : 'bg-[#252b2e] border-[#41494c] text-[#f0f1ed] hover:border-[#9eb5aa]'
            }`}
          >
            <Filter size={14} />
            <span className="hidden sm:inline">{t('twoSidedPll.filters', 'Filtres')}</span>
            <span className="font-mono text-[#9eb5aa]">({filteredCases.length})</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto p-3 sm:p-5 flex flex-col gap-3">
        {/* Barre de filtres */}
        {showFilters && (
          <section className="rounded-xl bg-[#202629] border border-[#394144] p-3.5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { setPreset(null); setSelectedFamilies([]); }}
                className={`min-h-9 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                  preset === null && selectedFamilies.length === 0
                    ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                    : 'bg-[#252b2e] border-[#41494c] text-slate-200 hover:border-[#9eb5aa]'
                }`}
              >
                {t('twoSidedPll.allPll', 'Tous les PLL (21)')}
              </button>
              <button
                type="button"
                onClick={() => { setPreset('2look-pll'); setSelectedFamilies([]); }}
                className={`min-h-9 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                  preset === '2look-pll'
                    ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                    : 'bg-[#252b2e] border-[#41494c] text-slate-200 hover:border-[#9eb5aa]'
                }`}
              >
                2-Look PLL (6)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: t('quiz.filter.all', 'Tous') },
                { id: 'mastered', label: t('quiz.filter.mastered', 'Maîtrisés') },
                { id: 'unmastered', label: t('quiz.filter.unmastered', 'Non maîtrisés') }
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMasteryFilter(opt.id)}
                  className={`min-h-8 px-2.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                    masteryFilter === opt.id
                      ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                      : 'bg-[#252b2e] border-[#394144] text-slate-300 hover:border-[#9eb5aa]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {pllFamilies.map(({ group, groupKey }) => {
                const active = selectedFamilies.includes(group) && preset === null;
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => toggleFamily(group)}
                    className={`min-h-8 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                      active
                        ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                        : 'bg-[#1b2023] border-[#394144] text-slate-300 hover:border-[#9eb5aa]'
                    }`}
                  >
                    {t(groupKey, { defaultValue: group })}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Score / Précision / Série (aucun chrono enregistré) */}
        <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
          <div className="p-2.5 rounded-xl bg-[#202629] border border-[#394144]">
            <div className="font-sans text-[10px] uppercase font-bold text-[#94a3b8]">{t('quiz.score', 'Score')}</div>
            <div className="text-base font-extrabold text-white">{score} / {answeredCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#202629] border border-[#394144]">
            <div className="font-sans text-[10px] uppercase font-bold text-[#94a3b8]">{t('quiz.accuracy', 'Précision')}</div>
            <div className="text-base font-extrabold text-[#9eb5aa]">{accuracy}%</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#202629] border border-[#394144]">
            <div className="font-sans text-[10px] uppercase font-bold text-[#94a3b8]">{t('quiz.streak', 'Série')}</div>
            <div className="text-base font-extrabold text-amber-300">{streak} <span className="text-[11px] text-[#94a3b8]">(max {bestStreak})</span></div>
          </div>
        </div>

        {/* Aucun cas */}
        {!currentCase ? (
          <div className="rounded-xl bg-[#202629] border border-[#394144] p-8 text-center text-sm text-[#94a3b8]">
            {t('quiz.filter.emptyPool', 'Aucun cas ne correspond aux filtres sélectionnés.')}
          </div>
        ) : (
          <section className="rounded-xl bg-[#202629] border border-[#394144] p-3.5 sm:p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-[#94a3b8]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#9eb5aa]">
                <Sparkles size={14} />
                <span>{t('twoSidedPll.hint', 'Identifiez ce PLL à partir de 2 faces adjacentes + face U.')}</span>
              </span>
            </div>

            <TwoSidedPllCube3D
              pllCase={currentCase}
              preAuf={orientation.preAuf}
              postAuf={orientation.postAuf}
              yRot={orientation.yRot}
            />

            {hasAnswered && (
              <div
                role="status"
                className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                  selectedAnswerId === currentCase.id
                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                    : 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-white">
                    PLL {currentCase.name}
                  </span>
                  <span className="font-mono text-xs text-slate-200">{currentCase.alg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => nextQuestion(filteredCases)}
                  className="min-h-9 inline-flex items-center gap-1 px-3 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
                >
                  <span>{t('quiz.nextCase', 'Cas suivant')}</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            )}

            {answerMode === 'mcq' ? (
              <div className="grid grid-cols-2 gap-2">
                {mcqOptions.map((opt, idx) => {
                  let cls = 'bg-[#252b2e] border-[#41494c] text-[#f0f1ed] hover:border-[#9eb5aa]';
                  if (hasAnswered) {
                    if (opt.id === currentCase.id) cls = 'bg-emerald-950/60 border-emerald-500 text-emerald-200';
                    else if (opt.id === selectedAnswerId) cls = 'bg-rose-950/60 border-rose-500 text-rose-200';
                    else cls = 'bg-[#1b2023] border-[#343c3f] text-[#64748b]';
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={hasAnswered}
                      onClick={() => handleAnswer(opt.id)}
                      className={`min-h-12 px-3 rounded-lg border flex items-center justify-between gap-2 text-sm font-bold cursor-pointer disabled:cursor-default transition-colors ${cls}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-[#1b2023] border border-[#394144] font-mono text-[11px] text-[#9eb5aa]">
                          {idx + 1}
                        </span>
                        <span>{opt.name}</span>
                      </span>
                      {hasAnswered && opt.id === currentCase.id && <Check size={16} />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  value={gridQuery}
                  onChange={e => setGridQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !hasAnswered && gridFilteredCases.length === 1) {
                      e.preventDefault();
                      handleAnswer(gridFilteredCases[0].id);
                    }
                  }}
                  placeholder={t('twoSidedPll.filterPlaceholder', 'Taper un nom de PLL (ex. T, Ua, Ga)...')}
                  aria-label={t('twoSidedPll.filterPlaceholder', 'Taper un nom de PLL')}
                  className="w-full min-h-10 px-3 rounded-lg bg-[#1b2023] border border-[#41494c] focus:border-[#9eb5aa] focus:outline-none text-xs text-white"
                />
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {gridFilteredCases.map(opt => {
                    let cls = 'bg-[#252b2e] border-[#41494c] text-[#f0f1ed] hover:border-[#9eb5aa]';
                    if (hasAnswered) {
                      if (opt.id === currentCase.id) cls = 'bg-emerald-950/60 border-emerald-500 text-emerald-200';
                      else if (opt.id === selectedAnswerId) cls = 'bg-rose-950/60 border-rose-500 text-rose-200';
                      else cls = 'bg-[#1b2023] border-[#343c3f] text-[#64748b]';
                    }
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={hasAnswered}
                        onClick={() => handleAnswer(opt.id)}
                        className={`min-h-10 px-2 rounded-lg border font-mono text-xs font-bold cursor-pointer disabled:cursor-default transition-colors ${cls}`}
                      >
                        {opt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default TwoSidedPllQuizPage;
