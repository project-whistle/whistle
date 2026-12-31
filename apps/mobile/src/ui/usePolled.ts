import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef } from 'react';

/** Runs right away and then again and again, but only while this screen is the one in front. */
export function usePolled(run: () => unknown, everyMs: number) {
  const latest = useRef(run);
  const focused = useIsFocused();
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (!focused) return;
    void latest.current();
    const timer = setInterval(() => void latest.current(), everyMs);
    return () => clearInterval(timer);
  }, [focused, everyMs]);
}
