'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  CalendarDots as CalendarIcon,
  CaretDown,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
} from '@phosphor-icons/react/dist/ssr';
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
  isValid,
  isAfter,
  startOfDay,
  parseISO,
} from 'date-fns';

interface AnimatedDatePickerProps {
  value: string; // "YYYY-MM-DD" format or empty string
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  placeholder?: string;
  allowClear?: boolean;
  disableFuture?: boolean;
  variant?: 'default' | 'compact';
  id?: string;
  triggerClassName?: string;
}

function safeParseDateValue(raw?: string): Date {
  if (!raw) return new Date();
  const parsed = parseISO(raw);
  return isValid(parsed) ? parsed : new Date();
}

export const AnimatedDatePicker = ({
  value,
  onChange,
  label,
  error,
  placeholder = '-- / -- / ----',
  allowClear = false,
  disableFuture = false,
  variant = 'default',
  id,
  triggerClassName = '',
}: AnimatedDatePickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMonthYearMode, setIsMonthYearMode] = useState(false);

  // The currently selected full date
  const [selectedDate, setSelectedDate] = useState(() => safeParseDateValue(value));

  // The month currently being viewed in the calendar
  const [viewDate, setViewDate] = useState(() => safeParseDateValue(value));
  const [pickerYear, setPickerYear] = useState(() => safeParseDateValue(value).getFullYear());

  // Direction for animation (1 for right, -1 for left)
  const [direction, setDirection] = useState(0);

  // Sync internal state with external value
  useEffect(() => {
    if (value) {
      const newDate = safeParseDateValue(value);
      setSelectedDate(newDate);
      setViewDate(newDate);
      setPickerYear(newDate.getFullYear());
    }
  }, [value]);

  const today = startOfDay(new Date());
  const currentYear = today.getFullYear();

  const handlePrevMonth = () => {
    setDirection(-1);
    setViewDate((prev) => subMonths(startOfMonth(prev), 1));
  };

  const handleNextMonth = () => {
    const nextMonthStart = addMonths(startOfMonth(viewDate), 1);
    if (disableFuture && isAfter(nextMonthStart, today)) return;
    setDirection(1);
    setViewDate(nextMonthStart);
  };

  const handleDateSelect = (day: Date) => {
    if (disableFuture && isAfter(startOfDay(day), today)) return;
    setSelectedDate(day);
  };

  const handleJumpToday = () => {
    const now = new Date();
    setSelectedDate(now);
    setViewDate(now);
    setPickerYear(now.getFullYear());
    setIsMonthYearMode(false);
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
    setIsMonthYearMode(false);
  };

  const handleConfirm = () => {
    onChange(format(selectedDate, 'yyyy-MM-dd'));
    setIsOpen(false);
    setIsMonthYearMode(false);
  };

  // Calendar math
  const monthStart = startOfMonth(viewDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const calendarDays = eachDayOfInterval({ start: startDate, end: endDate });

  const formatDisplayDate = () => {
    if (!value) return placeholder;
    const parsed = parseISO(value);
    return isValid(parsed) ? format(parsed, 'MMM d, yyyy') : placeholder;
  };

  const variants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 50 : -50,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -50 : 50,
      opacity: 0,
    }),
  };

  const isNextMonthDisabled = disableFuture && isAfter(addMonths(monthStart, 1), today);

  return (
    <>
      {/* Trigger Button */}
      <div className="flex flex-col w-full">
        {label && (
          <label
            htmlFor={id}
            className="text-sm font-medium text-theme-secondary mb-1.5 block font-body"
          >
            {label}
          </label>
        )}
        <button
          id={id}
          type="button"
          onClick={() => {
            const initial = safeParseDateValue(value);
            setSelectedDate(initial);
            setViewDate(initial);
            setPickerYear(initial.getFullYear());
            setIsMonthYearMode(false);
            setIsOpen(true);
          }}
          className={`flex items-center justify-between gap-2 w-full rounded-xl border transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/30 active:scale-[0.99] cursor-pointer ${
            variant === 'compact'
              ? 'px-3 py-2 min-h-[38px] text-xs font-medium bg-theme-base border-theme-border'
              : 'px-3.5 py-3 min-h-[46px] text-sm sm:text-base font-semibold bg-theme-elevated border-theme-border/60'
          } ${
            error
              ? 'border-theme-danger bg-theme-danger/10 text-theme-primary'
              : value
                ? 'hover:border-theme-accent text-theme-primary'
                : 'hover:border-theme-accent text-theme-secondary'
          } ${triggerClassName}`}
        >
          <span className="truncate">{formatDisplayDate()}</span>
          <CalendarIcon
            className={`${
              variant === 'compact' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'
            } shrink-0 text-theme-accent`}
            aria-hidden="true"
          />
        </button>
        {error && <span className="text-xs text-theme-danger mt-1">{error}</span>}
      </div>

      {/* Bottom Sheet Picker */}
      <BottomSheet
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false);
          setIsMonthYearMode(false);
        }}
        title="Select Date"
        elevated
      >
        <div className="flex flex-col items-center py-2">
          {/* Calendar Header */}
          <div className="flex items-center justify-between w-full mb-4 px-1">
            {isMonthYearMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  aria-label="Previous year"
                  className="p-2.5 rounded-full hover:bg-theme-elevated transition-colors text-theme-secondary cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMonthYearMode(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-theme-elevated text-lg font-bold text-theme-primary font-headline cursor-pointer"
                >
                  <span>{pickerYear}</span>
                  <CaretDown className="w-4 h-4 rotate-180 text-theme-accent" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPickerYear((y) => (disableFuture ? Math.min(currentYear, y + 1) : y + 1))
                  }
                  disabled={disableFuture && pickerYear >= currentYear}
                  aria-label="Next year"
                  className="p-2.5 rounded-full hover:bg-theme-elevated transition-colors text-theme-secondary disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="p-2.5 rounded-full hover:bg-theme-elevated transition-colors text-theme-secondary cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  data-testid="datepicker-month-year-toggle"
                  onClick={() => {
                    setPickerYear(viewDate.getFullYear());
                    setIsMonthYearMode(true);
                  }}
                  aria-label="Switch month or year"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-theme-elevated text-lg font-bold text-theme-primary font-headline cursor-pointer"
                >
                  <span>{format(viewDate, 'MMMM yyyy')}</span>
                  <CaretDown className="w-4 h-4 text-theme-accent" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  disabled={isNextMonthDisabled}
                  aria-label="Next month"
                  className="p-2.5 rounded-full hover:bg-theme-elevated transition-colors text-theme-secondary disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {isMonthYearMode ? (
            <div className="grid grid-cols-3 gap-2 w-full py-2 min-h-[290px] content-start">
              {Array.from({ length: 12 }, (_, idx) => {
                const candidate = new Date(pickerYear, idx, 1);
                const isFutureMonth = disableFuture && isAfter(startOfMonth(candidate), today);
                const isActiveMonth =
                  viewDate.getFullYear() === pickerYear && viewDate.getMonth() === idx;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isFutureMonth}
                    onClick={() => {
                      const nextDay = Math.min(
                        selectedDate.getDate(),
                        endOfMonth(candidate).getDate()
                      );
                      const updated = new Date(pickerYear, idx, nextDay);
                      setViewDate(candidate);
                      if (!disableFuture || !isAfter(startOfDay(updated), today)) {
                        setSelectedDate(updated);
                      }
                      setIsMonthYearMode(false);
                    }}
                    className={`py-3 rounded-xl text-sm font-semibold transition-colors ${
                      isActiveMonth
                        ? 'bg-theme-accent text-theme-on-accent shadow-sm cursor-pointer'
                        : isFutureMonth
                          ? 'text-theme-tertiary/40 cursor-not-allowed'
                          : 'bg-theme-base hover:bg-theme-elevated text-theme-primary border border-theme-border/40 cursor-pointer'
                    }`}
                  >
                    {format(candidate, 'MMM')}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Days of Week */}
              <div className="grid grid-cols-7 w-full mb-2">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
                  <div
                    key={day}
                    className="text-center text-xs font-bold text-theme-tertiary uppercase tracking-wider"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Grid (Animated) */}
              <div className="w-full relative h-[290px] overflow-hidden">
                <AnimatePresence initial={false} custom={direction} mode="popLayout">
                  <motion.div
                    key={viewDate.toISOString()}
                    custom={direction}
                    variants={variants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="grid grid-cols-7 gap-y-1.5 gap-x-1 absolute w-full"
                  >
                    {calendarDays.map((day, i) => {
                      const isSelected = isSameDay(day, selectedDate);
                      const isCurrentMonth = isSameMonth(day, viewDate);
                      const isTodayDate = isToday(day);
                      const isDisabledDay = disableFuture && isAfter(startOfDay(day), today);

                      return (
                        <div key={i} className="flex items-center justify-center h-10">
                          <button
                            type="button"
                            disabled={isDisabledDay}
                            onClick={() => handleDateSelect(day)}
                            className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200 ${
                              isSelected
                                ? 'bg-theme-accent text-theme-on-accent shadow-md scale-110 cursor-pointer'
                                : isDisabledDay
                                  ? 'text-theme-tertiary/30 cursor-not-allowed'
                                  : isTodayDate
                                    ? 'bg-theme-elevated text-theme-accent border border-theme-accent/30 cursor-pointer'
                                    : isCurrentMonth
                                      ? 'text-theme-primary hover:bg-theme-elevated cursor-pointer'
                                      : 'text-theme-tertiary/55 hover:bg-theme-elevated/50 cursor-pointer'
                            }`}
                          >
                            {format(day, 'd')}
                          </button>
                        </div>
                      );
                    })}
                  </motion.div>
                </AnimatePresence>
              </div>
            </>
          )}

          {/* Quick Actions & Confirm */}
          <div className="w-full mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-4 py-3.5 rounded-2xl bg-theme-base hover:bg-theme-elevated border border-theme-border text-sm font-semibold text-theme-primary transition-colors cursor-pointer"
            >
              Today
            </button>
            {allowClear && value && (
              <button
                type="button"
                onClick={handleClear}
                className="px-4 py-3.5 rounded-2xl bg-theme-base hover:bg-theme-elevated border border-theme-border text-sm font-semibold text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={handleConfirm}
              className="flex-1 py-3.5 bg-theme-accent text-theme-on-accent font-bold text-base rounded-2xl hover:bg-theme-accent-hover transition-colors shadow-lg active:scale-[0.98] cursor-pointer"
            >
              Confirm Date
            </button>
          </div>
        </div>
      </BottomSheet>
    </>
  );
};
