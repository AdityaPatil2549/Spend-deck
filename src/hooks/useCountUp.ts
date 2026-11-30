import { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';

/**
 * Custom hook to animate a number from 0 to a target value.
 * Uses Motion for smooth, spring-based or tweened animation.
 * Returns the current animated value as a string (can be formatted).
 */
const defaultFormatter = (val: number) => Math.round(val).toLocaleString('en-IN');

export function useCountUp(
 targetValue: number,
 duration: number = 1.5,
 formatter: (value: number) => string = defaultFormatter
) {
 const formatterRef = useRef(formatter);
 formatterRef.current = formatter;
 const [displayValue, setDisplayValue] = useState(() => formatterRef.current(0));

 useEffect(() => {
 if (targetValue === undefined || targetValue === null) return;

 const controls = animate(0, targetValue, {
 duration,
 ease: 'easeOut',
 onUpdate: (value) => {
 setDisplayValue(formatterRef.current(value));
 },
 });

 return () => controls.stop();
 }, [targetValue, duration]);

 return displayValue;
}
