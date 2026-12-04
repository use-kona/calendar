import { useEffect, useState } from 'react';

export function useCurrentMinute() {
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const current = new Date();
      setNow(current);
      timer = setTimeout(update, 60_000 - (+current % 60_000));
    };
    update();
    return () => clearTimeout(timer);
  }, []);
  return now;
}
