# Draw SVGs for website documentation

## Frame the diagram and make each step readable

Use the contribution map in `CONTRIBUTING.md` as the reference for a step-by-step guide. Read the finished map from left to right, then top to bottom.

![Four bordered cards show how to choose an issue, check setup, make the change, and share a pull request.](./docs/contributing/beginner-task-map.svg)

| Detail | Before ❌ Wrong for this map | After ✅ Right for this map |
| --- | --- | --- |
| Border | The cards had outlines, but the dark canvas had no outer stroke. | A rounded 3 px mint border frames the whole map. Its 1.5 px inset keeps the full stroke inside the viewBox. |
| Layout | Four narrow cards and three arrows shared one 920 px row. The longest hints ran past the card edge. | A 664 × 388 canvas fits a two-by-two grid. Each card has 18 px of left padding and two short lines of guidance. |
| Type | Step numbers shared the 16 px heading line. Hints were 13 px before the image was scaled down. | A 28 px title, 21 px action headings, and 16 px hints establish a reading order. Separate mint numbers mark steps 01–04. |
| Visual cues | Every card had the same shape with only text to identify the action. | An issue, terminal, code, or pull-request icon identifies each action alongside its text label. |

## Draw the feature as its TSX component renders

When a feature changes the UI, include an SVG mock of the affected screen or control. Read the functional component, its shared controls, and the visible strings for the chosen locale. Match their order, labels, spacing, icons, and conditional states. For an interaction, draw the same crop before and after the action so readers can spot what changed.

Name the component in the panel’s visible description and in the SVG’s `<desc>`. Use the exact filename with its extension, for example `SupportButton.tsx` for a change to the support button.

For example, `RequestReplanishmentButton.tsx` renders a large outlined button with a refresh icon on the right. The count badge appears only when the count exceeds zero. For the first successful request, draw these two states using the button’s info color, small corner radius, and rounded count badge.

```text
Before click                      After the count returns
╭──────────────────────────╮      ╭──────────────────────────────╮
│ Request replenishment  ↻ │      │ Request replenishment  ①   ↻ │
╰──────────────────────────╯      ╰──────────────────────────────╯
```

## Show the database change in the affected table

When the SVG covers a database change, take the table and column names from the write or migration. Draw a small table with example values. Keep existing data neutral. Use green for additions, red for removals, and a text label for each change. If a UI action triggers the write, connect that control to the affected row or cell and label the arrow with the action.

Give each affected table a visible subtitle in the form **DB Schema · table_name**, for example **DB Schema · public.23_categories**. If a diagram shows both a control and its database write, put the component filename beside the control and the table subtitle above the table.

This example follows the **Add category** control in `CategoriesForm.tsx` through `insertDBCategory`. Selecting **Root category (no parent)** explains the `NULL` in the new row. The illustration uses fictional categories and abbreviated IDs.

![The Add category button in CategoriesForm.tsx inserts Books into public.23_categories. The new row has a generated ID, parent_id NULL, and a green highlight labelled + New row.](./docs/contributing/category-insert-example.svg)

| Operation | What to draw in the SVG |
| --- | --- |
| Insert a row | For `insertDBCategory`, draw `23_categories` with the headers `id`, `name`, and `parent_id`. Keep an existing category visible. Add a **green horizontal row** with a sample ID, `Books`, and `NULL`. Place **+ New row** beside it. |
| Add a column | For the replenishment migration, draw `23_products` with an existing product ID. Add a **green vertical column** headed `replanishment_requests_count`, with **+ New column** above it and the default `0` in its cells. Preserve the schema’s spelling. |
| Update a value | For the button click above, keep the same product ID and highlight **one cell** under `replanishment_requests_count`. Label it **Updated · 0 → 1**. The button’s badge and the stored count should agree. |

The column comes from the [table migration](./tests/utils/versions/sql/0.1.1/tables.sql). The click increments it through the [database function](./tests/utils/versions/sql/0.1.1/functions.sql).

### Add a column or a whole table

In the after view, highlight the full column from header to sample value and label it **+ New column**. When the migration creates a table, frame the entire table in green and label it **+ New table**. Version 0.1.1 shows both cases.

![DB Schema · 23_users shows the new password_reset_required column in green with its default false. DB Schema · 23_versions shows the entire new table framed in green.](./docs/versions/0.1.1-schema.svg)

### Remove a column, rename a column, or change a component

In the before view, mark the removed column red and label it **− Removed column**. Leave it out of the after view. For a rename, show **old name → new name** and keep the same row key and value visible. In the fictional example below, row `P-08` loses `old_tag` and keeps `Lamp` when `title` becomes `name`.

For a component change, keep the crop, input data, and control state consistent across both views. Put the filename in the panel description and point to the changed element. The lower panel shows how to document a new count badge in `RequestReplanishmentButton.tsx` using the same count of three in both views.

![DB Schema · inventory shows old_tag removed in red and title renamed to name. The UI panel shows RequestReplanishmentButton.tsx before and after the count badge is added.](./docs/versions/rename-removal-ui-example.svg)

## Preview a new email

Draw the message the recipient will see. Use the sender, subject, and body from the release code. Label the intended audience alongside the preview and use a placeholder for the configured store URL.

![Version 0.1.2 release email from updates@jokik.fi showing its audience, subject, and plain-text store link.](./docs/versions/0.1.2-email.svg)

## Verify the rendered SVG

Embed the SVG in Markdown with alt text that conveys the steps or the result. Give the SVG a matching `viewBox`, a `<title>`, and a `<desc>` linked through `aria-labelledby` and `aria-describedby`. Inspect the rendered image at the documentation width and at a narrow viewport. Check the longest label, all four edges of the frame, and whether the change is still identifiable without color.
