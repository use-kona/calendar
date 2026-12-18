import {
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
} from '@ui-sdk/react/menu';
import type {
  KonaCalendarEvent,
  KonaCalendarArea,
  KonaCalendarEventMenuActions,
  KonaCalendarResponseStatus,
} from '../src/bundle.js';

const attendanceOptions = [
  ['accepted', 'Yes'],
  ['tentative', 'Maybe'],
  ['declined', 'No'],
] as const;

export type DemoMenuTarget =
  | { kind: 'event'; event: KonaCalendarEvent; actions: KonaCalendarEventMenuActions }
  | { kind: 'area'; area: KonaCalendarArea };

interface CalendarMenuProps {
  onEditArea?: (area: KonaCalendarArea) => void;
  onDeleteArea: (area: KonaCalendarArea) => void;
  onRespond: (event: KonaCalendarEvent, status: KonaCalendarResponseStatus) => void;
}

export function CalendarMenu({ onEditArea, onDeleteArea, onRespond }: CalendarMenuProps) {
  return (
    <MenuContent<DemoMenuTarget> className="demo-context-menu" aria-label="Calendar actions">
      {({ payload }) => {
        if (!payload) return null;
        if (payload.kind === 'area') {
          const { area } = payload;
          return (
            <>
              {onEditArea && (
                <MenuItem value="edit-area" onSelect={() => onEditArea(area)}>
                  Edit area
                </MenuItem>
              )}
              <MenuItem value="delete-area" destructive onSelect={() => onDeleteArea(area)}>
                Delete area
              </MenuItem>
            </>
          );
        }
        const { deleteEvent, deleteSelectedEvents, deletionAction } = payload.actions;
        const { event } = payload;
        return (
          <>
            {event.responseStatus && (!event.permissions || event.permissions.canRespond) && (
              <>
                <MenuRadioGroup<KonaCalendarResponseStatus>
                  aria-label="Going?"
                  value={event.responseStatus}
                  onValueChange={(status) => onRespond(event, status)}
                >
                  <div className="demo-menu-label" aria-hidden="true">
                    Going?
                  </div>
                  {attendanceOptions.map(([value, label]) => (
                    <MenuRadioItem key={value} value={value} closeOnSelect>
                      {label}
                      <MenuItemIndicator aria-hidden="true">✓</MenuItemIndicator>
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
                <MenuSeparator />
              </>
            )}
            {deleteSelectedEvents && (
              <MenuItem value="delete-selected" destructive onSelect={deleteSelectedEvents}>
                Delete or remove selected events
              </MenuItem>
            )}
            {deleteEvent && (
              <MenuItem value="delete" destructive onSelect={deleteEvent}>
                {deletionAction === 'remove'
                  ? 'Remove from this calendar'
                  : deleteSelectedEvents
                    ? 'Delete this event'
                    : 'Delete event'}
              </MenuItem>
            )}
            {!deleteEvent && !event.permissions?.canModify && (
              <MenuItem value="read-only" disabled>
                Read-only event
              </MenuItem>
            )}
          </>
        );
      }}
    </MenuContent>
  );
}
