// src/components/Daily/DailyCalendarPanel.jsx
// Panneau calendrier mensuel, statistiques de streak (>= 1 défi complété/jour)
// et badges de statut par mode (scramble, cross, fewest).
import React, { useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Grid,
  Sparkles
} from '@getpapillon/papicons';
import { formatLocalDateKey, parseLocalDateKey } from '../../utils/daily/dailyDate';
import {
  computeDailyStreakStats,
  isDailyDayCompleted,
  isDailyModeCompleted
} from '../../utils/daily/dailyStreak';
import { formatTimerValue } from '../../utils/timerUtils';

const MODE_META = [
  { mode: 'scramble', Icon: Clock },
  { mode: 'cross', Icon: Grid },
  { mode: 'fewest', Icon: Sparkles }
];

function toDateKey(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftMonth(year, month, delta) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function formatScrambleSummary(scrambleRecord) {
  const best = scrambleRecord?.bestAttempt;
  if (!best) return null;
  const penalty = best.penalty === 'dnf' ? 'DNF' : best.penalty === '+2' ? '+2' : null;
  return formatTimerValue(best.timeMs, penalty);
}

export function DailyCalendarPanel({
  historyByDate = {},
  selectedDateKey = null,
  onSelectDate = null,
  todayKey: todayKeyProp = null
}) {
  const { t, i18n } = useTranslation();
  const todayKey = useMemo(
    () => (todayKeyProp && parseLocalDateKey(todayKeyProp) ? todayKeyProp : formatLocalDateKey()),
    [todayKeyProp]
  );

  const [internalSelected, setInternalSelected] = useState(todayKey);
  const activeDateKey = selectedDateKey && parseLocalDateKey(selectedDateKey)
    ? selectedDateKey
    : internalSelected;

  const initialParsed = parseLocalDateKey(activeDateKey) || parseLocalDateKey(todayKey);
  const [viewMonth, setViewMonth] = useState(() => ({
    year: initialParsed.year,
    month: initialParsed.month
  }));

  useEffect(() => {
    const parsed = parseLocalDateKey(activeDateKey);
    if (parsed) {
      setViewMonth({ year: parsed.year, month: parsed.month });
    }
  }, [activeDateKey]);

  const streakStats = useMemo(
    () => computeDailyStreakStats(historyByDate, todayKey),
    [historyByDate, todayKey]
  );

  const locale = i18n.language === 'en' ? 'en-US' : 'fr-FR';

  const monthLabel = useMemo(() => {
    try {
      const d = new Date(viewMonth.year, viewMonth.month - 1, 1);
      return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(d);
    } catch {
      return `${viewMonth.year}-${String(viewMonth.month).padStart(2, '0')}`;
    }
  }, [viewMonth.year, viewMonth.month, locale]);

  const weekdayLabels = useMemo(() => {
    // Lundi -> Dimanche (2024-01-01 est un lundi)
    const labels = [];
    for (let i = 0; i < 7; i += 1) {
      try {
        const d = new Date(2024, 0, 1 + i);
        labels.push(new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(d));
      } catch {
        labels.push(['L', 'M', 'M', 'J', 'V', 'S', 'D'][i]);
      }
    }
    return labels;
  }, [locale]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.month - 1, 1);
    const daysInMonth = new Date(viewMonth.year, viewMonth.month, 0).getDate();
    // Convert JS getDay() (0=Sun..6=Sat) -> Monday-first index (0=Mon..6=Sun)
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const cells = [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ type: 'blank', key: `blank-pre-${i}` });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = toDateKey(viewMonth.year, viewMonth.month, day);
      const record = historyByDate?.[dateKey] || null;
      const completed = isDailyDayCompleted(record);
      const isToday = dateKey === todayKey;
      const isSelected = dateKey === activeDateKey;
      const isFuture = dateKey > todayKey;
      cells.push({
        type: 'day',
        key: dateKey,
        day,
        dateKey,
        record,
        completed,
        isToday,
        isSelected,
        isFuture
      });
    }

    return cells;
  }, [viewMonth.year, viewMonth.month, historyByDate, todayKey, activeDateKey]);

  const activeDayRecord = historyByDate?.[activeDateKey] || null;
  const activeDayCompleted = isDailyDayCompleted(activeDayRecord);

  const handleSelectDay = (dateKey) => {
    setInternalSelected(dateKey);
    if (typeof onSelectDate === 'function') {
      onSelectDate(dateKey);
    }
  };

  return (
    <section
      className="daily-calendar-panel rounded-xl bg-[#202629] border border-[#394144] p-4 sm:p-5 flex flex-col gap-4 text-left"
      aria-label={t('app.daily.calendar.title', 'Calendrier & Streak')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#252b2e] border border-[#41494c] flex items-center justify-center text-[#9eb5aa]">
            <Calendar size={17} />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#f0f1ed] leading-tight">
              {t('app.daily.calendar.title', 'Calendrier & Streak')}
            </h2>
            <p className="text-[11px] text-[#94a3b8]">
              {t('app.daily.calendar.ruleHint', '1 défi complété suffit pour valider la journée.')}
            </p>
          </div>
        </div>
      </div>

      {/* KPIs Streak */}
      <div className="daily-streak-grid grid grid-cols-3 gap-2">
        <div className="daily-streak-card rounded-lg bg-[#252b2e] border border-[#394144] px-3 py-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.calendar.currentStreak', 'Série actuelle')}
          </div>
          <div className="text-lg sm:text-xl font-mono font-extrabold text-[#9eb5aa] mt-0.5">
            {streakStats.currentStreak}{t('app.daily.calendar.daysUnit', 'j')}
          </div>
        </div>
        <div className="daily-streak-card rounded-lg bg-[#252b2e] border border-[#394144] px-3 py-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.calendar.bestStreak', 'Meilleure série')}
          </div>
          <div className="text-lg sm:text-xl font-mono font-extrabold text-[#f0f1ed] mt-0.5">
            {streakStats.bestStreak}{t('app.daily.calendar.daysUnit', 'j')}
          </div>
        </div>
        <div className="daily-streak-card rounded-lg bg-[#252b2e] border border-[#394144] px-3 py-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.calendar.totalDays', 'Jours validés')}
          </div>
          <div className="text-lg sm:text-xl font-mono font-extrabold text-[#f0f1ed] mt-0.5">
            {streakStats.totalCompletedDays}
          </div>
        </div>
      </div>

      {/* Navigation mensuelle */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => setViewMonth(prev => shiftMonth(prev.year, prev.month, -1))}
          className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[#f0f1ed] cursor-pointer"
          aria-label={t('app.daily.calendar.prevMonth', 'Mois précédent')}
        >
          <ChevronLeft size={16} />
        </button>

        <div className="text-xs sm:text-sm font-bold capitalize text-[#f0f1ed]">
          {monthLabel}
        </div>

        <button
          type="button"
          onClick={() => setViewMonth(prev => shiftMonth(prev.year, prev.month, 1))}
          className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[#f0f1ed] cursor-pointer"
          aria-label={t('app.daily.calendar.nextMonth', 'Mois suivant')}
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Grille calendaire */}
      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-[#94a3b8]">
          {weekdayLabels.map((lbl, idx) => (
            <div key={idx} className="py-1 truncate">
              {lbl}
            </div>
          ))}
        </div>

        <div className="daily-calendar-grid grid grid-cols-7 gap-1">
          {calendarCells.map((cell) => {
            if (cell.type === 'blank') {
              return <div key={cell.key} className="h-9 sm:h-10" aria-hidden="true" />;
            }

            let cellStyle = 'bg-[#1b2023] border-[#394144] text-slate-300 hover:border-[#9eb5aa]';
            if (cell.completed) {
              cellStyle = 'bg-[#263831] border-[#4e7a67] text-[#e7f3ed] font-bold';
            }
            if (cell.isFuture) {
              cellStyle = 'bg-[#1b2023]/50 border-[#2d3336] text-slate-600 cursor-not-allowed';
            }
            if (cell.isSelected) {
              cellStyle += ' ring-2 ring-[#9eb5aa] ring-offset-1 ring-offset-[#202629]';
            }

            return (
              <button
                key={cell.key}
                type="button"
                disabled={cell.isFuture}
                onClick={() => handleSelectDay(cell.dateKey)}
                data-date={cell.dateKey}
                data-completed={cell.completed ? 'true' : 'false'}
                aria-pressed={cell.isSelected}
                aria-label={`${cell.dateKey} — ${
                  cell.completed
                    ? t('app.daily.calendar.completedDay', 'Journée validée')
                    : t('app.daily.calendar.pendingDay', 'Non validée')
                }`}
                className={`daily-day-cell relative h-9 sm:h-10 rounded-lg border text-xs font-mono flex items-center justify-center transition-colors ${
                  cell.isFuture ? '' : 'cursor-pointer'
                } ${cellStyle}`}
              >
                <span>{cell.day}</span>
                {cell.completed && (
                  <span
                    className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-[#9eb5aa]"
                    aria-hidden="true"
                  />
                )}
                {cell.isToday && !cell.completed && (
                  <span
                    className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-300"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Statut des 3 défis pour le jour sélectionné */}
      <div className="pt-2 border-t border-[#394144] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#f0f1ed]">
            {t('app.daily.calendar.selectedDate', {
              date: activeDateKey,
              defaultValue: `Bilan du ${activeDateKey}`
            })}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              activeDayCompleted
                ? 'bg-[#263831] border-[#4e7a67] text-[#9eb5aa]'
                : 'bg-[#252b2e] border-[#394144] text-[#94a3b8]'
            }`}
          >
            {activeDayCompleted
              ? t('app.daily.status.completed', 'Validé')
              : t('app.daily.status.pending', 'À faire')}
          </span>
        </div>

        <div className="daily-mode-badges grid grid-cols-1 sm:grid-cols-3 gap-2">
          {MODE_META.map(({ mode, Icon }) => {
            const done = isDailyModeCompleted(activeDayRecord, mode);
            let metricText = t('app.daily.status.pending', 'À faire');
            if (mode === 'scramble' && activeDayRecord?.scramble?.attemptsCount > 0) {
              const formatted = formatScrambleSummary(activeDayRecord.scramble);
              metricText = formatted || `${activeDayRecord.scramble.attemptsCount}`;
            } else if (mode === 'cross' && activeDayRecord?.cross?.bestMoveCount !== null && activeDayRecord?.cross?.bestMoveCount !== undefined) {
              metricText = `${activeDayRecord.cross.bestMoveCount} HTM · ${formatTimerValue(activeDayRecord.cross.bestTimeMs)}`;
            } else if (mode === 'fewest' && activeDayRecord?.fewest) {
              metricText = activeDayRecord.fewest.solved
                ? `${activeDayRecord.fewest.bestMoveCount} / ≤${activeDayRecord.fewest.targetMoves}`
                : `${activeDayRecord.fewest.bestMoveCount ?? '--'} / ≤${activeDayRecord.fewest.targetMoves}`;
            }

            return (
              <div
                key={mode}
                data-mode={mode}
                data-completed={done ? 'true' : 'false'}
                className={`daily-mode-badge rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                  done
                    ? 'bg-[#22302b] border-[#385a49] text-[#f0f1ed]'
                    : 'bg-[#1b2023] border-[#394144] text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon size={14} className={done ? 'text-[#9eb5aa] shrink-0' : 'text-slate-500 shrink-0'} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">
                      {t(`app.daily.${mode}.title`, mode)}
                    </div>
                    <div className="text-[10px] font-mono text-[#94a3b8] truncate">
                      {metricText}
                    </div>
                  </div>
                </div>
                {done && <Check size={14} className="text-[#9eb5aa] shrink-0" />}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default DailyCalendarPanel;
