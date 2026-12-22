// src/components/algos/MethodeCFOP3x3.jsx
import React, { useState, useEffect, useMemo } from 'react';
import '../../styles/trainer.css';
import { useNavigate, Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Menu,
  Check,
  Play,
  Bookmark,
  Filter,
  Cross,
  Sparkles
} from '@getpapillon/papicons';
import { BackButton } from '../BackButton';
import { CFOP_SECTIONS, CFOP_DATA } from '../../data/cfopData';
import { CubeDiagram2D } from './CubeDiagram2D';
import { AlgoDemoModal } from './AlgoDemoModal';
import { AlgoTrainerQuizModal } from './AlgoTrainerQuizModal';
import { localizeCFOPGroups } from '../../i18n/localizeData';
import { paths } from '../../routes/routeConfig';
import { useLearnedAlgosStore } from '../../store/useLearnedAlgosStore';
import { useAlgoStatsStore } from '../../store/useAlgoStatsStore';
import { CfopAlgoStatsBlock } from './CfopAlgoStatsBlock';

export function MethodeCFOP3x3({ onBack, onTestAlgo, onTestSmartCube, activeSection: controlledSection, onSectionChange }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sections = CFOP_SECTIONS.map(section => ({
    ...section,
    label: t(`data.section.cfop.${section.id}`)
  }));
  const [localSection, setLocalSection] = useState('F2L');
  const activeSection = controlledSection ?? localSection;
  const setActiveSection = onSectionChange ?? setLocalSection;

  const handleTestSmartCube = (item) => {
    if (typeof onTestSmartCube === 'function') {
      onTestSmartCube(item);
    } else {
      navigate(paths.smartCubeAlgo(item.id), {
        state: { fromSection: activeSection }
      });
    }
  };
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);
  const [showOnlyUnlearned, setShowOnlyUnlearned] = useState(false);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const learnedIds = useLearnedAlgosStore(state => state.learnedIds);
  const toggleLearnedId = useLearnedAlgosStore(state => state.toggleLearned);
  const hydrateAlgoStats = useAlgoStatsStore(state => state.hydrate);

  useEffect(() => {
    void hydrateAlgoStats();
  }, [hydrateAlgoStats]);

  const toggleLearned = (id, e) => {
    if (e) e.stopPropagation();
    toggleLearnedId(id);
  };

  const rawGroups = CFOP_DATA[activeSection];
  const groups = useMemo(
    () => localizeCFOPGroups(activeSection, rawGroups || [], t),
    [activeSection, rawGroups, t]
  );
  const activeSectionLabel = sections.find(section => section.id === activeSection)?.label || activeSection;
  const totalCases = groups.reduce((acc, g) => acc + g.cases.length, 0);
  const learnedCount = groups.reduce(
    (acc, g) => acc + g.cases.filter(c => learnedIds.includes(c.id)).length,
    0
  );

  const isQuizAvailable = ['OLL', '2-LOOK OLL', 'PLL', '2-LOOK PLL'].includes(activeSection);
  const quizCases = useMemo(() => groups.flatMap(g => g.cases), [groups]);
  const weaknessDrillPath = useMemo(() => {
    const base = `${paths.smartCubeQuiz()}?mode=weakness-drill`;
    if (['OLL', '2-LOOK OLL'].includes(activeSection)) return `${base}&category=OLL`;
    if (['PLL', '2-LOOK PLL'].includes(activeSection)) return `${base}&category=PLL`;
    return base;
  }, [activeSection]);

  return (
    <div className="trainer-page">
      <header className="trainer-topbar">
        <BackButton onClick={onBack} />
        <div className="trainer-topbar-center">
          <h1 className="trainer-topbar-title">{t('method.cfop3x3.title', { section: activeSectionLabel })}</h1>
          <span className="trainer-progress-pill">
            {t('algo.learnedCount', { count: learnedCount, total: totalCases })}
          </span>
        </div>
        <div className="trainer-topbar-actions">
          {isQuizAvailable && (
            <>
              <button
                className="trainer-quiz-trigger-btn"
                onClick={() => setIsQuizOpen(true)}
                title={t('quiz.startTraining', { defaultValue: 'Entraînement Quiz' })}
              >
                <span>{t('quiz.modeTitle', { defaultValue: 'Quiz' })}</span>
              </button>
              <Link
                to={paths.smartCubeQuiz()}
                className="trainer-icon-btn"
                title={t('smartCube.hub.quiz.title', 'Quiz OLL / PLL')}
              >
                <Sparkles size={15} />
                <span>{t('smartCube.hub.quiz.short', 'Quiz Cube')}</span>
              </Link>
            </>
          )}
          <Link
            to={weaknessDrillPath}
            className="trainer-icon-btn"
            title={t('smartCube.quiz.weaknessDrill.button', { defaultValue: 'Drill points faibles' })}
          >
            <Sparkles size={15} />
            <span>{t('smartCube.quiz.weaknessDrill.button', { defaultValue: 'Drill points faibles' })}</span>
          </Link>
          {['PLL', '2-LOOK PLL'].includes(activeSection) && (
            <Link
              to={paths.twoSidedPllQuiz()}
              className="trainer-icon-btn"
              title={t('twoSidedPll.title', '2-Sided PLL')}
            >
              <span>2-Sided PLL</span>
            </Link>
          )}
          <button
            className="trainer-icon-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label={t('algo.categoryMenu')}
          >
            <Menu size={16} />
            <span>{t('algo.categories')}</span>
          </button>
        </div>
      </header>

      <div className="trainer-tabs-bar">
        <div className="trainer-tabs-scroll">
          {sections.map(sec => (
            <button
              key={sec.id}
              className={`trainer-tab-btn ${activeSection === sec.id ? 'active' : ''}`}
              onClick={() => setActiveSection(sec.id)}
            >
              {sec.label}
            </button>
          ))}
        </div>
        <button
          className={`trainer-filter-chip ${showOnlyUnlearned ? 'active' : ''}`}
          onClick={() => setShowOnlyUnlearned(v => !v)}
        >
          <Filter size={14} />
          <span>{showOnlyUnlearned ? t('algo.onlyToLearn') : t('algo.showAll')}</span>
        </button>
      </div>

      {drawerOpen && (
        <div className="trainer-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <aside className="trainer-drawer" onClick={e => e.stopPropagation()}>
            <div className="trainer-drawer-banner">
              <div>
                <div className="trainer-drawer-banner-title">{t('algo.training')}</div>
                <div className="trainer-drawer-banner-sub">{t('algo.selectStage')}</div>
              </div>
              <button className="algo-modal-close" onClick={() => setDrawerOpen(false)}>
                <Cross size={18} />
              </button>
            </div>
            <nav className="trainer-drawer-nav">
              {sections.map(sec => (
                <button
                  key={sec.id}
                  className={`trainer-drawer-item ${activeSection === sec.id ? 'active' : ''}`}
                  onClick={() => {
                    setActiveSection(sec.id);
                    setDrawerOpen(false);
                  }}
                >
                  <Bookmark size={18} />
                  <span>{sec.label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <main className="trainer-content">
        {groups.map(group => {
          const filteredCases = showOnlyUnlearned
            ? group.cases.filter(c => !learnedIds.includes(c.id))
            : group.cases;

          if (filteredCases.length === 0) return null;

          return (
            <section key={group.group} className="trainer-group-section">
              <h2 className="trainer-group-header">{group.group}</h2>
              <div className="trainer-cards-grid">
                {filteredCases.map(item => {
                  const isLearned = learnedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`trainer-algo-card ${isLearned ? 'is-learned' : ''}`}
                      onClick={() => setSelectedCase(item)}
                    >
                      <button
                        className={`card-learned-badge ${isLearned ? 'learned' : ''}`}
                        onClick={e => toggleLearned(item.id, e)}
                        title={isLearned ? t('algo.markedLearned') : t('algo.notMarkedLearned')}
                      >
                        <Check size={16} />
                      </button>

                      <div className="trainer-card-diagram">
                        <CubeDiagram2D
                          size={3}
                          alg={item.alg}
                          setup={item.setup}
                          yellowTop={item.yellowTop}
                          maskMode={item.maskMode}
                          view={item.view}
                          arrows={item.arrows}
                        />
                      </div>

                      <div className="trainer-card-formula">{item.alg}</div>

                      <div className="trainer-card-name">
                        {t('common.nameLabel')} <span>{item.name}</span>
                      </div>

                      {isQuizAvailable && (
                        <CfopAlgoStatsBlock caseId={item.id} compact />
                      )}

                      <div className="trainer-card-actions" onClick={e => e.stopPropagation()}>
                        <button
                          className="card-mini-btn"
                          onClick={() => setSelectedCase(item)}
                        >
                          <Play size={14} />
                          <span>{t('common.demo3d')}</span>
                        </button>
                        <button
                          className="card-mini-btn test"
                          onClick={() =>
                            onTestAlgo &&
                            onTestAlgo({
                              ...item,
                              size: 3
                            })
                          }
                        >
                          <Play size={15} />
                          <span>{t('common.test')}</span>
                        </button>
                        <button
                          className="card-mini-btn smart-cube"
                          style={{ background: '#23333d', borderColor: '#385161', color: '#93c5fd' }}
                          onClick={() => handleTestSmartCube(item)}
                          title={t('smartCube.algoTest.testOnSmartCube', 'Tester sur Smart Cube')}
                        >
                          <Sparkles size={14} />
                          <span>Smart Cube</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>

      {selectedCase && (
        <AlgoDemoModal
          algoCase={selectedCase}
          size={3}
          isLearned={learnedIds.includes(selectedCase.id)}
          onToggleLearned={id => toggleLearned(id)}
          onTestAlgo={caseObj =>
            onTestAlgo &&
            onTestAlgo({
              ...caseObj,
              size: 3
            })
          }
          onTestSmartCube={handleTestSmartCube}
          onClose={() => setSelectedCase(null)}
        />
      )}

      {isQuizAvailable && (
        <AlgoTrainerQuizModal
          isOpen={isQuizOpen}
          onClose={() => setIsQuizOpen(false)}
          cases={quizCases}
          size={3}
          categoryName={`CFOP ${activeSectionLabel}`}
          onTestAlgo={onTestAlgo}
        />
      )}
    </div>
  );
}
