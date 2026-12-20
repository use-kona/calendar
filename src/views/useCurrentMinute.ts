import { useEffect, useState } from 'react';

import { millisecondsPerMinute } from './eventDates.js';

export function useCurrentMinute() {
  const [now, setNow] = useState<Date>();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const current = new Date();
      setNow(current);
      timer = setTimeout(update, millisecondsPerMinute - (current.getTime() % millisecondsPerMinute));
    };

    update();
    return () => clearTimeout(timer);
  }, []);

  return now;
}
