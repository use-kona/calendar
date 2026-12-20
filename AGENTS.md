# Calendar development

## Keep code readable

- Follow nearby conventions. Use descriptive names that make units clear, such as `startMinute` and `durationMs`.
- Keep related logic together. Separate distinct steps with a blank line and give each shared rule one home.
- Prefer straightforward control flow. Use comments to explain surprising constraints or trade-offs.

## Check performance for every new feature

- Aim for a steady 60 FPS or better across all calendar interactions and animations, including scrolling, dragging, resizing, and switching views.
- Profile the feature and any interactions it affects in the local demo with a realistic, busy calendar. Compare existing interactions before and after the change under the same conditions.
- Check frame times and dropped frames. An average of 60 FPS can hide visible pauses. Investigate regressions, fix them, and measure again.
- Report what you tested and what you measured. If you couldn't profile an interaction, say which one and why.
