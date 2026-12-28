import { useEffect, useRef, useState } from "react";
import type { Weekday } from "../api/types";
import { todayWeekday } from "../lib/weekdays";

const CHECK_EVERY_MS = 30_000;

/**
 * Le jour choisi dans une semaine. Quand minuit passe (ou que l'appli est
 * rouverte le lendemain), le jour choisi suit s'il était sur « aujourd'hui ».
 */
export function useSelectedDay(onCurrentWeek: boolean) {
  const [today, setToday] = useState<Weekday>(todayWeekday);
  const [selected, setSelected] = useState<Weekday>(today);
  const previous = useRef(today);

  useEffect(() => {
    const id = setInterval(() => setToday(todayWeekday()), CHECK_EVERY_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const before = previous.current;
    previous.current = today;
    if (before !== today && onCurrentWeek) setSelected((s) => (s === before ? today : s));
  }, [today, onCurrentWeek]);

  return { today, selected, setSelected };
}
