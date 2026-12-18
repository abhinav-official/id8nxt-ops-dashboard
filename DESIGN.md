# Dashboard design

The console leads with the attention banner and three decision metrics, followed by filters, ranked services and the selected service's daily usage.

## Visual system

Use a pale neutral canvas, white panels, dark slate text and teal accents. Amber identifies attention. Status badges include text and a colored marker. Panels use restrained borders and rounded corners. Numeric values use tabular figures.

## Responsive behavior

Desktop shows a full ranked table. Narrow layouts show rank, service, status and reason first, with an expandable detail section for means, change, volume, present days and flags. Filters combine with AND. The chart selection persists when filters hide its service and identifies the selection as outside the current filters.

## Accessibility

Use semantic headings, labeled native selects, keyboard-operable service buttons and visible focus indicators. Announce loading, error and attention states. The chart has an accessible description and a daily data table. Missing dates produce gaps in the line. Text and status colors use high-contrast foregrounds.

## States

Loading, empty, error and partial states can be inspected with the local Vite demonstration flag described in README. Network errors offer retry. Chart failures have a separate retry.
