import { periodCount } from './useDateVirtualizer.js';

const snapSlots = Array.from({ length: periodCount }, (_, slot) => slot);

export function DateSnapTrack() {
  return (
    <div
      className="kona-scheduler__day-snap-track"
      style={{ gridTemplateColumns: `repeat(${periodCount}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {snapSlots.map((slot) => (
        <span key={slot} />
      ))}
    </div>
  );
}
