// Made by scripts/mockups/roam-parts.ts from @earendil-works/elanor-react 0.3.3 (MIT). Don't change it by hand.
export const ROAM_PARTS: Readonly<
	Record<string, { readonly about: string; readonly attributes: Readonly<Record<string, string>> }>
> = {
	"ui-checkbox.group": {
		about: "Provides a shared state to a series of checkboxes. Documentation: [Base UI Checkbox Group](https://base-ui.com/react/components/checkbox-group)",
		attributes: {
			defaultValue: "string[]",
			disabled: "boolean",
		},
	},
	"ui-checkbox.root": {
		about: "",
		attributes: {
			defaultChecked: "boolean",
			disabled: "boolean",
			checked: "boolean",
		},
	},
	"ui-checkbox.indicator": {
		about: "",
		attributes: {},
	},
	"ui-chip.icon": {
		about: "A decorative 16px icon before the label. Use `Chip.Separator` between labels.",
		attributes: {},
	},
	"ui-chip.label": {
		about: "Single-line text. A leading label uses the secondary text color and keeps up to half the chip's width. The last label truncates first. With `render={<q />}`, the ellipsis stays inside the quotation marks.",
		attributes: {},
	},
	"ui-chip.progress": {
		about: 'A 2px [Base UI Progress](https://base-ui.com/react/components/progress) bar along the bottom of the chip. Renders a `span` with `role="progressbar"`. Give it an `aria-label`.',
		attributes: {},
	},
	"ui-chip.remove": {
		about: 'An [Icon button](/components/icon-button/) that removes the chip. Give it an `aria-label` naming the item, such as "Remove design.pdf", and remove the item in `onClick`.',
		attributes: {
			semantic:
				"neutral | information | negative | positive. The hue of the icon and the fill. `neutral`, the default, is the interface's own.",
		},
	},
	"ui-chip.root": {
		about: 'A single-line `span` no wider than its container. Use `render` for a list item, a link, or a `button` with `type="button"` and an `onClick` handler.',
		attributes: {
			variant: "outline | soft. `outline` adds a border. `soft` fills the chip and rounds the ends.",
			density: "compact | default. Use `default` for lists (24px tall) and `compact` for running text (20px tall).",
			semantic:
				"neutral | negative | positive | warning. Tints the fill of `soft` or the edge of `outline`; say the state in words too.",
		},
	},
	"ui-chip.separator": {
		about: "The arrow between a place's label and the item's name, as in \"devbox › build.mjs\". Points to the name, mirrored in right-to-left text, and is hidden from assistive technology, which reads the two labels in order.",
		attributes: {},
	},
	"ui-collapsible.static-root": {
		about: "A collapsible for static pages; `createCollapsible` makes it work.",
		attributes: {
			"data-elanor":
				"string. More `enhance` names for this element, space-separated; they run after the component's own.",
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
			defaultOpen: "boolean",
		},
	},
	"ui-collapsible.static-trigger": {
		about: "",
		attributes: {
			disabled: "boolean",
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-collapsible.static-panel": {
		about: "",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-collapsible.root": {
		about: "",
		attributes: {
			disabled: "boolean",
			defaultOpen: "boolean",
		},
	},
	"ui-collapsible.trigger": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-collapsible.panel": {
		about: "",
		attributes: {},
	},
	"ui-composer.root": {
		about: "Holds the prompt value, undo history, and settings. Renders no element. Parts and hooks work anywhere inside `Composer.Root`, including portals and siblings of `Composer.Panel`.",
		attributes: {
			value: "ComposerValue<T>. Controlled text and chips in order. Update this value in `onValueChange`.",
			defaultValue:
				"ComposerValue<T>. Initial uncontrolled value and the value to restore on form reset. Defaults to `[]`.",
			historyKey: "string. Identifies a draft's undo history. Use a distinct key for each draft.",
			submitShortcut:
				"enter | mod-enter. Defaults to `enter` for Enter or Alt+Enter. Use `mod-enter` to require Cmd or Ctrl.",
			disabled:
				"boolean. Disables the prompt, `Composer.Attach`, and `Composer.Submit`. Disable `Composer.Stop` and custom controls separately.",
			readOnly: "boolean. Allows focus and copying but blocks edits, chip insertion, and submission.",
			name: "string. The name the form submits the text under. A `Field.Root`'s `name` takes precedence.",
			required: "boolean. Whether the form requires text before it submits.",
			form: "string. The `id` of the form the prompt belongs to, when it isn't inside it.",
			actionsRef:
				"RefObject<ComposerActions<T> | null>. Receives the composer's actions, the object `Composer.useActions()` returns.",
		},
	},
	"ui-composer.panel": {
		about: "Stacks `Composer.Header`, `Composer.InputGroup`, and `Composer.Footer` in a full-width `div`, including in flex and grid layouts. Pass `render={<form />}` to route form submission to `Composer.Root`'s `onSubmit`.",
		attributes: {},
	},
	"ui-composer.header": {
		about: "Stacks notices, errors, or a reply preview above the input group with a gap between children. Follows the frame's width and position, not the text inset.",
		attributes: {},
	},
	"ui-composer.input-group": {
		about: "Frames `Composer.Prompt` and `Composer.Controls`. Presses outside the text keep focus in place so the phone keyboard stays open. This doesn't affect popups.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-composer.controls": {
		about: "Groups controls in DOM order. Use `render` to supply a layout such as `Stack`.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-composer.attach": {
		about: 'Opens the file picker and calls `Composer.Root`\'s `onAttach` with reason `picker`. This `IconButton` defaults to the label "Attach files" and uses `density="default"`. A disabled or read-only composer disables it.',
		attributes: {
			accept: "string. File types to offer in the picker. Doesn't restrict pastes or drops.",
			multiple: "boolean. Allow multiple files in the picker. Defaults to `true`.",
			capture:
				'boolean | "user" | "environment". The camera to take a photo or video with on phones, as a file input\'s `capture`.',
			hierarchy: "tertiary | primary | secondary. Visual emphasis. Use one `primary` button per view.",
			semantic:
				"neutral | information | negative | positive. The hue of the icon and the fill. `neutral`, the default, is the interface's own.",
		},
	},
	"ui-composer.submit": {
		about: 'Submits the form or, outside a form, calls `Composer.Root`\'s `onSubmit` with the click. This tertiary `IconButton` uses `semantic="information"`, `density="default"`, and the label "Send".',
		attributes: {},
	},
	"ui-composer.stop": {
		about: 'Stop the reply in `onClick`. This primary `IconButton` uses `density="default"` and the label "Stop". Render it inside `Composer.Root`.',
		attributes: {
			semantic:
				"neutral | information | negative | positive. The hue of the icon and the fill. `neutral`, the default, is the interface's own.",
		},
	},
	"ui-composer.footer": {
		about: "Places controls and figures below the input group without setting a text style. The default `--composer-footer-inset` of 2px suits ghost controls.",
		attributes: {},
	},
	"ui-composer.prompt": {
		about: "Edits text and chips. Name it with `aria-label` or `Field.Label`. Grows to `maxRows` or 40% of the viewport height, then scrolls. Call `preventDefault()` in `onKeyDown` to handle a key before Composer does.",
		attributes: {
			placeholder: "string. Hint for an empty prompt. Keep it to one line. It doesn't replace the accessible name.",
			maxRows: "number. Maximum lines before scrolling. Use a positive integer. Defaults to 10.",
		},
	},
	"ui-drawer.popup": {
		about: "",
		attributes: {},
	},
	"ui-drawer.title": {
		about: "",
		attributes: {},
	},
	"ui-drawer.description": {
		about: "",
		attributes: {},
	},
	"ui-drawer.root": {
		about: "",
		attributes: {},
	},
	"ui-drawer.trigger": {
		about: "",
		attributes: {},
	},
	"ui-drawer.content": {
		about: "",
		attributes: {},
	},
	"ui-drawer.close": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.root": {
		about: "",
		attributes: {
			clearValue:
				"NonNullable<Multiple extends true ? Value[] : Value>. The value `Clear` restores. `Clear` hides when the selection matches this value.",
			defaultValue: "NonNullable<SelectInputValue<Value, Multiple>>",
			disabled: "boolean",
			defaultOpen: "boolean",
		},
	},
	"ui-dropdown.label": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.prefix": {
		about: "A label inside the trigger, before the value. Use it instead of `Label`.",
		attributes: {},
	},
	"ui-dropdown.trigger": {
		about: "The button that opens the list. Renders `data-density` and `data-variant`.",
		attributes: {
			density: "compact | default. `compact` removes block padding but keeps the default target height.",
			variant: "default | ghost. `ghost` has no fill or border until hovered or open, and fits its content.",
			disabled: "boolean",
		},
	},
	"ui-dropdown.icon": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.popup": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.list": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.item": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-dropdown.item-indicator": {
		about: "A check at the end of the selected item.",
		attributes: {},
	},
	"ui-dropdown.group": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.group-label": {
		about: "",
		attributes: {},
	},
	"ui-dropdown.separator": {
		about: "",
		attributes: {
			orientation: '"horizontal". Separators must be horizontal.',
		},
	},
	"ui-dropdown.control": {
		about: "Joins the trigger and Clear in one fill. `data-has-value` is set while a value is selected.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-dropdown.clear": {
		about: "Restores `clearValue` and focuses the trigger. Renders only when the selection differs from `clearValue`. Put it after `Trigger` inside `Control`.",
		attributes: {
			"aria-label": 'string. Names the button, such as "Clear Status filter".',
			disabled: "boolean",
		},
	},
	"ui-dropdown.value-count": {
		about: 'A muted count of the selected values after the first, such as "+2".',
		attributes: {
			count: 'number. How many values to count, shown as "+2". Nothing renders below 1.',
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
		},
	},
	"ui-dropdown.value": {
		about: "",
		attributes: {
			placeholder: "an icon's name or words",
		},
	},
	"ui-dropdown.item-text": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.root": {
		about: "",
		attributes: {
			disabled: "boolean",
			grid: "false. Whether list items are presented in a grid layout. When enabled, arrow keys navigate across rows and columns inferred from DOM rows.",
			defaultOpen: "boolean",
			defaultValue: "NonNullable<ComboboxInputValue<Value, Multiple>>",
			clearValue:
				"NonNullable<Multiple extends true ? Value[] : Value>. The value `Clear` restores. `Clear` hides when the selection matches this value.",
		},
	},
	"ui-searchable-dropdown.label": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.prefix": {
		about: "A label inside the trigger, before the value. Use it instead of `Label`.",
		attributes: {},
	},
	"ui-searchable-dropdown.trigger": {
		about: "The button that opens the list. Renders `data-density` and `data-variant`.",
		attributes: {
			density: "compact | default. `compact` removes block padding but keeps the default target height.",
			variant: "default | ghost. `ghost` has no fill or border until hovered or open, and fits its content.",
			disabled: "boolean",
		},
	},
	"ui-searchable-dropdown.icon": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.popup": {
		about: "Keeps its largest size while open, so it doesn't shrink as the search narrows the list.",
		attributes: {},
	},
	"ui-searchable-dropdown.input-group": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.input": {
		about: "Put the input directly inside `InputGroup` to align typed text with the items. Give it a label or `aria-label`. The placeholder doesn't replace a label.",
		attributes: {
			type: "search | text",
			placeholder:
				'string. Shown after the search icon until the first character, such as "Search models". Without it, only the icon shows.',
			disabled: "boolean",
			checked: "boolean",
		},
	},
	"ui-searchable-dropdown.list": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.item": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-searchable-dropdown.item-indicator": {
		about: "A check at the end of the selected item.",
		attributes: {},
	},
	"ui-searchable-dropdown.group": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.group-label": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.separator": {
		about: "",
		attributes: {
			orientation: '"horizontal". Separators must be horizontal.',
		},
	},
	"ui-searchable-dropdown.empty": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.status": {
		about: "",
		attributes: {},
	},
	"ui-searchable-dropdown.control": {
		about: "Joins the trigger and Clear in one fill. `data-has-value` is set while a value is selected.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-searchable-dropdown.clear": {
		about: "Restores `clearValue` and focuses the trigger. Renders only when the selection differs from `clearValue`. Put it after `Trigger` inside `Control`.",
		attributes: {
			"aria-label": 'string. Names the button, such as "Clear Status filter".',
			disabled: "boolean",
		},
	},
	"ui-searchable-dropdown.value-count": {
		about: 'A muted count of the selected values after the first, such as "+2".',
		attributes: {
			count: 'number. How many values to count, shown as "+2". Nothing renders below 1.',
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
		},
	},
	"ui-searchable-dropdown.value": {
		about: "",
		attributes: {
			placeholder: "an icon's name or words",
		},
	},
	"ui-search-and-filter-bar.root": {
		about: 'Places a search input and filter controls in one row. Give it `role="search"` and an `aria-label`.',
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-and-filter-bar.search": {
		about: "Holds the search input, usually a Search.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-and-filter-bar.filters": {
		about: "Holds the filter controls, such as Dropdowns. While the filters drawer is open, they render in its FiltersSlot instead, so keep their values in your state, with `value` and `onValueChange`.",
		attributes: {
			layout: "content | tracks. `content` sizes each filter to its content and wraps filters onto new rows.",
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-and-filter-bar.filters-trigger": {
		about: "Replaces inline filters on narrow bars. Use with `FiltersDrawer` inside a bar. Outside a bar, opens the surrounding `Drawer.Root`.",
		attributes: {
			density:
				"compact | default. `compact` makes the button as tall as compact controls, but keeps the default target height.",
			disabled: "boolean",
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-and-filter-bar.filters-drawer": {
		about: "The filters drawer. Compose a Drawer.Title, a FiltersSlot, and FiltersActions inside.",
		attributes: {},
	},
	"ui-search-and-filter-bar.filters-slot": {
		about: "Where the Filters render inside the filters drawer.",
		attributes: {
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
		},
	},
	"ui-search-and-filter-bar.filters-status": {
		about: 'Announces the results while the filters drawer is open, such as "12 members". The page behind the drawer is inert, so its own status region is not announced.',
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-and-filter-bar.filters-actions": {
		about: "Stacks the drawer's buttons at full width. Put the primary action last, nearest the thumb.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.root": {
		about: "A search that opens in a modal dialog. Put a `Trigger` and a `Popup` inside. For a keyboard shortcut, pass a `handle` from `createHandle()` and call `open(null)` from your key listener.",
		attributes: {
			defaultOpen: "boolean",
		},
	},
	"ui-search-dialog.trigger": {
		about: "Opens the dialog. It looks like a search field, with its text as the placeholder.",
		attributes: {
			shortcut: "an icon's name or words. Displays keys on devices that support hover. Bind the shortcut yourself.",
			disabled: "boolean",
		},
	},
	"ui-search-dialog.popup": {
		about: "Contains `Form`, `Results`, and `Footer`, in that order. Control the query here with `value` and `onValueChange`. The dialog selects the first result as matches arrive.",
		attributes: {
			backdropVariant: "default | blur. `blur` blurs the page behind the backdrop this part renders.",
			"aria-label": 'string. The accessible name, such as "Search documentation".',
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.form": {
		about: "Holds `Input` and `Close`. Without results, Enter submits the form.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.input": {
		about: 'A combobox that takes focus when the dialog opens. Give it an accessible name. Uses `type="text"` so Escape closes the dialog instead of clearing the query.',
		attributes: {
			disabled: "boolean",
			checked: "boolean",
			placeholder: "string",
		},
	},
	"ui-search-dialog.close": {
		about: "Closes the dialog.",
		attributes: {
			"aria-label": 'string. The accessible name, such as "Close search".',
			disabled: "boolean",
		},
	},
	"ui-search-dialog.results": {
		about: "The area below the form, for `Message`s, the `List`, and a `Status`. It scrolls in a scroll area, whose scrollbar overlays the results instead of narrowing them.",
		attributes: {},
	},
	"ui-search-dialog.status": {
		about: 'Put the result count here, such as "5 results". Only screen readers announce it.',
		attributes: {},
	},
	"ui-search-dialog.message": {
		about: "What the results area shows instead of results, such as an `EmptyState`.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.list": {
		about: "The results, a listbox the field controls. Put `Result`s inside.",
		attributes: {
			"aria-label": 'string. The accessible name, such as "Results".',
		},
	},
	"ui-search-dialog.result": {
		about: "A link with `ResultContext`, `ResultTitle`, and `ResultExcerpt` inside. The selected link gets the active fill. `value` defaults to `href`. Pass your router's link as `render` to replace the default `a` element.",
		attributes: {
			href: "string. The result's URL. Choosing the result follows it.",
			disabled: "boolean",
		},
	},
	"ui-search-dialog.result-context": {
		about: "Where the result sits, such as its section.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.result-title": {
		about: "",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.result-excerpt": {
		about: "Up to two lines of the matching text.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.footer": {
		about: "The bottom row, for `Hint`s. Shown on devices that hover, which usually have keyboards.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.hint": {
		about: "A key hint, such as `KeyboardKey`s followed by what they do.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.static-root": {
		about: "A search dialog for static pages; `createModal`, `createScrollArea`, and `createSearchDialog` make it work. Renders no element.",
		attributes: {
			id: "string. The dialog's id, so other buttons can open it with `commandfor`. Generated by default.",
		},
	},
	"ui-search-dialog.static-trigger": {
		about: "",
		attributes: {
			shortcut: "an icon's name or words. Displays keys on devices that support hover. Bind the shortcut yourself.",
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
			disabled: "boolean",
		},
	},
	"ui-search-dialog.static-popup": {
		about: "Renders `data-backdrop-variant`.",
		attributes: {
			backdropVariant: "default | blur. `blur` blurs the page behind the backdrop this part renders.",
			"data-elanor":
				"string. More `enhance` names for this element, space-separated; they run after the component's own.",
			"aria-label": 'string. The accessible name, such as "Search documentation".',
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.static-input": {
		about: "",
		attributes: {
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
			disabled: "boolean",
			checked: "boolean",
			placeholder: "string",
		},
	},
	"ui-search-dialog.static-close": {
		about: "",
		attributes: {
			"aria-label": 'string. The accessible name, such as "Close search".',
			disabled: "boolean",
			density:
				"compact | default. `compact`, the default, fits the fill to the icon; `default` is the medium size, as tall as a default Button.",
			hierarchy: "tertiary | primary | secondary. Visual emphasis. Use one `primary` button per view.",
			semantic:
				"neutral | information | negative | positive. The hue of the icon and the fill. `neutral`, the default, is the interface's own.",
		},
	},
	"ui-search-dialog.static-results": {
		about: "The area below the form, for `StaticMessage`s, the `StaticList`, and a `StaticStatus`.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.static-status": {
		about: "Announces the result count to assistive technology. Visually hidden.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.static-message": {
		about: "",
		attributes: {
			state: "idle | short | loading | empty | error. `idle` means no query. `short` means one character. Use `loading` and `error` for the source and `empty` for no matches.",
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.static-query": {
		about: 'The query, inside a `StaticMessage`, such as "No results for …".',
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-search-dialog.static-list": {
		about: "`createSearchDialog` adds up to ten results with context, title, and excerpt.",
		attributes: {
			"aria-label": 'string. The accessible name, such as "Results".',
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
		},
	},
	"ui-empty-state.root": {
		about: "",
		attributes: {},
	},
	"ui-empty-state.illustration": {
		about: "",
		attributes: {},
	},
	"ui-empty-state.body": {
		about: "",
		attributes: {},
	},
	"ui-empty-state.copy": {
		about: "",
		attributes: {},
	},
	"ui-empty-state.title": {
		about: "",
		attributes: {
			level: "HeadingLevel. Heading level. Follow the page outline.",
		},
	},
	"ui-empty-state.description": {
		about: "",
		attributes: {},
	},
	"ui-empty-state.actions": {
		about: "",
		attributes: {},
	},
	"ui-field.root": {
		about: "",
		attributes: {},
	},
	"ui-field.label": {
		about: "",
		attributes: {},
	},
	"ui-field.description": {
		about: "",
		attributes: {},
	},
	"ui-field.error": {
		about: "",
		attributes: {},
	},
	"ui-field.control": {
		about: "",
		attributes: {
			defaultValue: "string | number | readonly string[]",
			disabled: "boolean",
			checked: "boolean",
			placeholder: "string",
		},
	},
	"ui-field.item": {
		about: "",
		attributes: {},
	},
	"ui-fieldset.root": {
		about: "",
		attributes: {},
	},
	"ui-fieldset.legend": {
		about: "",
		attributes: {},
	},
	"ui-file-card.actions": {
		about: 'A `div` for buttons at the end of the header, outside the title\'s press target. Use `IconButton` with `density="default"` and `hierarchy="tertiary"`.',
		attributes: {},
	},
	"ui-file-card.description": {
		about: 'The file type with its size or its version, such as "PDF · 1.2 MB", beside the Title in `semantic.color.text.secondary`. It keeps its width while the Title truncates. Renders a `span`.',
		attributes: {},
	},
	"ui-file-card.icon": {
		about: "The icon of the file type, such as a page for an HTML file, `semantic.dimension.size.icon` in `semantic.color.icon.secondary`. Hidden from assistive technology. Renders a `span`.",
		attributes: {},
	},
	"ui-file-card.root": {
		about: "An `article` named by `FileCard.Title`. Renders `data-status`, `data-overflowing`, and `data-expanded`, plus `aria-busy` while loading.",
		attributes: {
			status:
				"loading | error | loaded. `loading` shows a placeholder. `loaded` shows the content. `error` shows `Media`'s `errorLabel`.",
			expanded: "boolean. Controls whether the preview shows all content that exceeds the height limit.",
			defaultExpanded: "boolean. Starts the preview at full height.",
		},
	},
	"ui-file-card.title": {
		about: 'Names the card. Renders a single-line `span` with a hover tooltip for truncated names. To open the file, render a link or a `button` with `type="button"`.',
		attributes: {},
	},
	"ui-file-card.media": {
		about: "Full-width preview below the header. Renders a divider, a `div`, and a button for content that exceeds the height limit. Moving focus beyond the visible preview also expands it. An `img` fills the width.",
		attributes: {
			showMoreLabel: "string. The label of the button that shows the whole content.",
			showLessLabel: "string. Label for the button that collapses the preview.",
			errorLabel: "string. The text in place of the content while the Root's `status` is `error`.",
		},
	},
	"ui-file-tree.root": {
		about: "",
		attributes: {
			items: "readonly Node[]. Nested tree data. Keep the reference stable between renders.",
			expanded: "readonly string[]. Ids of open folders (controlled).",
			defaultExpanded: "readonly string[]. Ids of folders open on first render (uncontrolled).",
			currentId:
				"string. Id of the current file. Its folders open when it changes, and it becomes the tree's Tab stop while focus is elsewhere.",
		},
	},
	"ui-file-tree.item": {
		about: 'A row with `role="treeitem"`. Pass `render={<a href={url} />}` for file links.',
		attributes: {},
	},
	"ui-file-tree.item-icon": {
		about: "Chevron and folder icon for folders, file icon for files. Pass children to replace the icon.",
		attributes: {},
	},
	"ui-file-tree.item-label": {
		about: "The name. Truncates with an ellipsis; indentation stays intact.",
		attributes: {},
	},
	"ui-grid.root": {
		about: "",
		attributes: {
			columns: "GridColumns. Number of equal tracks.",
			gap: "small | xxSmall | xSmall | medium | large | xLarge. Space between tracks.",
		},
	},
	"ui-grid.item": {
		about: "",
		attributes: {
			span: "GridResponsiveSpan. Tracks to span, or `full` for a full row.",
			start: "GridResponsiveStart. Track to start on, or `end` for the row's end. Keyed like `span`; full rows ignore it.",
		},
	},
	"ui-grid.subgrid": {
		about: "",
		attributes: {
			span: "GridResponsiveSpan. Tracks to span, or `full` for a full row.",
			start: "GridResponsiveStart. Track to start on, or `end` for the row's end. Keyed like `span`; full rows ignore it.",
		},
	},
	"ui-image-grid.image": {
		about: 'An `img` that fills the cell and reports load status to `ImageGrid.Item`. Defaults to `decoding="async"` and `draggable={false}`. Pass `width` and `height` to reserve space.',
		attributes: {
			alt: "string. Describe the picture, or pass an empty string when the Item has an `aria-label`.",
		},
	},
	"ui-image-grid.item": {
		about: 'A `button` with `type="button"`. Use `render` for a dialog trigger, a link, or a noninteractive `div`. Set `type="button"` yourself on a custom button.',
		attributes: {},
	},
	"ui-image-grid.overlay": {
		about: "Content over the whole cell, centered on `semantic.color.background.scrim`, such as \"+2\" for the pictures you don't show. Part of the Item's name unless the Item has an `aria-label`. Renders a `span`.",
		attributes: {},
	},
	"ui-image-grid.root": {
		about: "A `div` that arranges thumbnails by item count. One picture fills the width. Two or more use two columns. With three, the first spans both rows. The width stops at `semantic.dimension.size.maxWidth.imageGrid`.",
		attributes: {},
	},
	"ui-key-value.inline": {
		about: "",
		attributes: {},
	},
	"ui-key-value.grid": {
		about: "",
		attributes: {},
	},
	"ui-key-value.key": {
		about: "",
		attributes: {},
	},
	"ui-key-value.value": {
		about: "",
		attributes: {},
	},
	"ui-list.item": {
		about: "One item of a list. Nest a `List.Root` inside for a sublist.",
		attributes: {},
	},
	"ui-list.root": {
		about: "A bulleted list of items. Renders `ul` by default; use `render={<ol />}` for a numbered list.",
		attributes: {},
	},
	"ui-marker.action": {
		about: 'Optional button after the label. Name the action with `aria-label`, such as "Cancel compaction". If it removes the marker, move focus yourself. Renders a `button` with `type="button"`.',
		attributes: {},
	},
	"ui-marker.label": {
		about: 'One line of text with an optional leading icon. Long labels end in an ellipsis. Use a direct `Link` child with `variant="inherit"` to truncate only the link. Renders a `span`.',
		attributes: {},
	},
	"ui-marker.root": {
		about: "A conversation event that needs no response. Renders a `div` without a role, with `data-placement` and `data-active`. Announces the label on active mount and when `active` changes, but not during hydration.",
		attributes: {
			placement:
				"center | start | end. Defaults to `center` between two lines. `start` and `end` align to an edge without lines.",
			active: "boolean. Pulses the label while an operation runs. Defaults to `false`.",
		},
	},
	"ui-menu.popup": {
		about: "",
		attributes: {},
	},
	"ui-menu.item": {
		about: "",
		attributes: {
			icon: "an icon's name or words. Decorative icon before the label.",
			endAdornment: "an icon's name or words. Content after the label, such as an icon.",
		},
	},
	"ui-menu.link-item": {
		about: "",
		attributes: {
			icon: "an icon's name or words. Decorative icon before the label.",
			endAdornment: "an icon's name or words. Content after the label, such as an icon.",
		},
	},
	"ui-menu.group": {
		about: "",
		attributes: {},
	},
	"ui-menu.group-label": {
		about: "",
		attributes: {},
	},
	"ui-menu.separator": {
		about: "",
		attributes: {
			orientation: '"horizontal". Menu separators are always horizontal.',
		},
	},
	"ui-menu.root": {
		about: "",
		attributes: {},
	},
	"ui-menu.trigger": {
		about: "",
		attributes: {},
	},
	"ui-message.actions": {
		about: 'Groups icon buttons beside the bubble or at the start of `Message.Footer`. Use `density="default"` beside the bubble. Footer icons are 16px wide. Renders a `div`.',
		attributes: {},
	},
	"ui-message.bubble": {
		about: "Fits its content up to 85% of the row and `semantic.dimension.size.maxWidth.content.small`. Prose uses the UI typeface. Renders a `div`. Pass it to `ContextMenu.Trigger` as `render` for a message menu.",
		attributes: {},
	},
	"ui-message.footer": {
		about: "Renders a `div` below the message. Use it for a note below a bubble or for `Message.Actions` and `Message.Time` below a reply.",
		attributes: {},
	},
	"ui-message.info": {
		about: "Put `Message.Status` and `Message.Time` here immediately after `Message.Text`. Renders a `div` on the last line of text or beside the disclosure button.",
		attributes: {},
	},
	"ui-message.pending-icon": {
		about: "Decorative 12px clock for an unsent message. Put it in `Message.Status` with a `label`. The hand turns once per `semantic.transition.spin` unless the person prefers reduced motion.",
		attributes: {},
	},
	"ui-message.quote": {
		about: "What the message answers, as plain text, cut to two lines. Renders a `blockquote`.",
		attributes: {},
	},
	"ui-message.root": {
		about: "An `article` for one message. Use `Message.Bubble` for prompts or render replies directly. `Message.Sender` names the article unless you set `aria-label` or `aria-labelledby`.",
		attributes: {
			align: "start | end. Defaults to `start`. Use `end` for the current person's messages.",
			pending: "boolean. Fades the bubble for queued messages. Defaults to `false`.",
			time: 'string. Formatted time, such as `"14:32"`. `Message.Time` displays it and `Message.Text` reserves space for it on the last line.',
		},
	},
	"ui-message.sender": {
		about: 'Names `Message.Root` using an ID that Root generates. Long names end in an ellipsis. Renders a `div` with `data-color`. If the name opens something, pass `render={<button type="button" />}`.',
		attributes: {
			color: "MessageSenderColor. The sender's color. Without it, the name is in the secondary text color.",
		},
	},
	"ui-message.skeleton": {
		about: "A loading message: `Message.Root` and `Message.Bubble` with placeholder lines, as wide as a bubble can be. `className`, `style` and `ref` go to the bubble.",
		attributes: {
			align: "start | end. Aligns the placeholder like `Message.Root`. Defaults to `start`.",
			lines: "number. Number of placeholder lines. Defaults to 2. The last line is shorter.",
		},
	},
	"ui-message.time": {
		about: "Displays `Root`'s `time` in tabular numbers. Pass `dateTime` for the native `time` element. Children override `time`, set `data-children`, and move `Info` to a separate line.",
		attributes: {},
	},
	"ui-message.status": {
		about: "Reserves 12px before the time. Pass `label` and an icon to show a button with the label as its accessible name and a hint on hover, focus, and tap.",
		attributes: {
			label: "string. What the status means, also the button's name.",
		},
	},
	"ui-message.text": {
		about: "Holds text, chips, mentions, and quotes. Collapses after 12 lines without limiting search, copying, or screen readers. Focusing a hidden control expands the text.",
		attributes: {
			showMoreLabel: 'string. Expand button text. Defaults to "Show more".',
			showLessLabel: 'string. Collapse button text. Defaults to "Show less".',
		},
	},
	"ui-meter.root": {
		about: "",
		attributes: {
			semantic:
				"neutral | negative | warning. Indicator color. Defaults to `neutral`. Set `warning` or `negative` at your thresholds.",
		},
	},
	"ui-meter.label": {
		about: "",
		attributes: {},
	},
	"ui-meter.track": {
		about: "",
		attributes: {},
	},
	"ui-meter.indicator": {
		about: "",
		attributes: {},
	},
	"ui-meter.value": {
		about: "",
		attributes: {},
	},
	"ui-modal.popup": {
		about: "",
		attributes: {},
	},
	"ui-modal.title": {
		about: "",
		attributes: {},
	},
	"ui-modal.description": {
		about: "",
		attributes: {},
	},
	"ui-modal.body": {
		about: "",
		attributes: {},
	},
	"ui-modal.actions": {
		about: "",
		attributes: {},
	},
	"ui-modal.root": {
		about: "",
		attributes: {},
	},
	"ui-modal.trigger": {
		about: "",
		attributes: {},
	},
	"ui-modal.close": {
		about: "",
		attributes: {},
	},
	"ui-modal.static-root": {
		about: "A modal for static pages; `createModal` makes it work. Renders no element.",
		attributes: {
			id: "string. The dialog's id, so other buttons can open it with `commandfor`. Generated by default.",
		},
	},
	"ui-modal.static-trigger": {
		about: "",
		attributes: {},
	},
	"ui-modal.static-popup": {
		about: "Native `dialog` with its own backdrop. Renders `data-backdrop-variant`. Name it with `StaticTitle`.",
		attributes: {
			backdropVariant: "default | blur. Dims the page by default. Set `blur` to blur it too.",
			"data-elanor": "string. Space-separated `enhance` names to run after the modal behavior.",
		},
	},
	"ui-modal.static-title": {
		about: "",
		attributes: {},
	},
	"ui-modal.static-description": {
		about: "",
		attributes: {},
	},
	"ui-modal.static-close": {
		about: "",
		attributes: {},
	},
	"ui-notice.action": {
		about: 'Text button for an action such as retrying. Handle it in `onClick`. Renders a `button` with `type="button"` and `data-touch-press` during a touch press.',
		attributes: {},
	},
	"ui-notice.actions": {
		about: "Groups one or two `Notice.Action` buttons. They move below the title if it would have less than `semantic.dimension.size.minWidth.notice.title` available. Renders a `div`.",
		attributes: {},
	},
	"ui-notice.close": {
		about: 'Hides the notice, then calls `Root`\'s `onClose`. Remove the notice and restore focus there. Renders a `button` with `type="button"` and `data-touch-press` during a touch press.',
		attributes: {},
	},
	"ui-notice.count": {
		about: "Countdown text in tabular numbers instead of `Notice.Actions`. Update the text yourself. A live notice announces the count when it appears and when `active` changes, not on every tick. Renders a `span`.",
		attributes: {},
	},
	"ui-notice.detail": {
		about: "Extra information below the title. Use `Notice.Trigger` to toggle it. Put error codes in `code`. Renders a `Collapsible.Panel` with a `div` inside. Unmounts when closed by default.",
		attributes: {},
	},
	"ui-notice.icon": {
		about: "Shows the icon for `semantic` and cross-fades when it changes. Pass a child to override it. Renders a `span` hidden from screen readers. Describe the event in the title.",
		attributes: {},
	},
	"ui-notice.progress": {
		about: "Shades the elapsed fraction of the wait between `start` and `end`. Fades out when `active`. Hidden if `end` is at or before `start`, with reduced motion, or in forced colors. Renders a `span` hidden from screen readers.",
		attributes: {
			start: "number. When the wait started, in milliseconds since the epoch, as `Date.now()` gives it.",
			end: "number. When the wait ends, in milliseconds since the epoch, as `Date.now()` gives it.",
		},
	},
	"ui-notice.root": {
		about: "A conversation event with optional actions. Renders a `div` without a role. Keep live notices outside live regions to avoid duplicate announcements. `open` controls `Notice.Detail`, not dismissal.",
		attributes: {
			semantic: "information | negative | warning. Sets the colors and default icon. Defaults to `information`.",
			active: "boolean. Highlights work in progress and fades out `Notice.Progress`. Defaults to `false`.",
			live: "boolean. Defaults to `true`. Set `false` for history to skip the fade-in and announcements.",
		},
	},
	"ui-notice.title": {
		about: "A short explanation of what happened. Wraps without truncating. Renders a `div`. Use `Notice.Trigger` instead if you include `Notice.Detail`.",
		attributes: {},
	},
	"ui-notice.trigger": {
		about: "Replaces `Notice.Title` with a button that toggles `Notice.Detail`. The arrow follows the last word and rotates on open. A `div` wraps the button. Props, `ref`, and `render` go to the button.",
		attributes: {},
	},
	"ui-otpfield.root": {
		about: "Groups the slots and owns the value. Render one `Input` per character of `length`.",
		attributes: {},
	},
	"ui-otpfield.input": {
		about: 'One character slot. Label every slot after the first, for example "Character 2 of 6".',
		attributes: {
			disabled: "boolean",
			checked: "boolean",
			placeholder: "string",
		},
	},
	"ui-otpfield.separator": {
		about: "Separates groups of slots without counting toward `length`.",
		attributes: {},
	},
	"ui-page-header.root": {
		about: "",
		attributes: {},
	},
	"ui-page-header.row": {
		about: "",
		attributes: {},
	},
	"ui-page-header.title": {
		about: "",
		attributes: {
			level: "HeadingLevel. Heading level. Follow the page outline; `level` doesn't change the size.",
		},
	},
	"ui-page-header.description": {
		about: "",
		attributes: {},
	},
	"ui-page-header.actions": {
		about: "",
		attributes: {},
	},
	"ui-pagination.root": {
		about: 'Navigation landmark named "Pagination" by default. Set `aria-label` to identify the list.',
		attributes: {
			summary: 'string. Position text before the links, such as "Page 2 of 5".',
		},
	},
	"ui-pagination.link": {
		about: "",
		attributes: {
			disabled: "boolean. Removes `href` and the tab stop, such as for Previous on the first page.",
		},
	},
	"ui-pagination.separator": {
		about: "Decorative separator between links. Defaults to `|`. Screen readers skip it.",
		attributes: {},
	},
	"ui-popover.popup": {
		about: "",
		attributes: {},
	},
	"ui-popover.title": {
		about: "",
		attributes: {},
	},
	"ui-popover.description": {
		about: "",
		attributes: {},
	},
	"ui-popover.root": {
		about: "",
		attributes: {},
	},
	"ui-popover.trigger": {
		about: "",
		attributes: {},
	},
	"ui-popover.close": {
		about: "",
		attributes: {},
	},
	"ui-popover.static-root": {
		about: "A popover for static pages; `createPopover` makes it work. Renders no element.",
		attributes: {
			id: "string. The popover's id, so other buttons can open it with `popovertarget`. Generated by default.",
		},
	},
	"ui-popover.static-trigger": {
		about: "",
		attributes: {},
	},
	"ui-popover.static-popup": {
		about: "",
		attributes: {},
	},
	"ui-popover.static-title": {
		about: "",
		attributes: {},
	},
	"ui-popover.static-description": {
		about: "",
		attributes: {},
	},
	"ui-popover.static-close": {
		about: "",
		attributes: {},
	},
	"ui-progressive-disclosure.root": {
		about: "",
		attributes: {
			defaultOpen: "boolean",
			disabled: "boolean",
		},
	},
	"ui-progressive-disclosure.panel": {
		about: "",
		attributes: {},
	},
	"ui-progressive-disclosure.trigger": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-radio.group": {
		about: "Provides shared state to a series of radio buttons. Renders a `<div>` element. Documentation: [Base UI Radio Group](https://base-ui.com/react/components/radio-group)",
		attributes: {
			disabled: "boolean",
			defaultValue: "NonNullable<Value>",
		},
	},
	"ui-radio.root": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-radio.indicator": {
		about: "",
		attributes: {},
	},
	"ui-scroll-area.root": {
		about: "",
		attributes: {},
	},
	"ui-scroll-area.content": {
		about: "",
		attributes: {},
	},
	"ui-scroll-area.thumb": {
		about: "",
		attributes: {},
	},
	"ui-scroll-area.static-root": {
		about: "A scroll area for static pages. Bind `createScrollArea` for custom scrollbars.",
		attributes: {
			"data-elanor":
				"string. More `enhance` names for this element, space-separated; they run after the component's own.",
		},
	},
	"ui-scroll-area.static-content": {
		about: "",
		attributes: {},
	},
	"ui-scroll-area.static-thumb": {
		about: "",
		attributes: {},
	},
	"ui-section.root": {
		about: "",
		attributes: {},
	},
	"ui-section.content": {
		about: "",
		attributes: {},
	},
	"ui-section.separator": {
		about: "",
		attributes: {
			span: "GridResponsiveSpan. Number of grid tracks to span. Defaults to all 12. Accepts `Grid.Item` container breakpoints.",
			orientation: '"horizontal". Only horizontal is supported.',
		},
	},
	"ui-segmented-control.root": {
		about: "",
		attributes: {
			defaultValue: "readonly Value[]",
			disabled: "boolean",
			orientation: '"horizontal". Only horizontal is supported.',
			multiple:
				"false. When `false` only one item in the group can be pressed. If any item in the group becomes pressed, the others will become unpressed.",
			density:
				"compact | default. `compact` removes the items' block padding but keeps their default target height.",
		},
	},
	"ui-segmented-control.item": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-sidebar.root": {
		about: "",
		attributes: {
			collapsed: "boolean. Collapsed state, when controlled.",
			defaultCollapsed: "boolean. Set to `true` to start an uncontrolled sidebar collapsed.",
		},
	},
	"ui-sidebar.trigger": {
		about: "",
		attributes: {},
	},
	"ui-sidebar.header": {
		about: "",
		attributes: {},
	},
	"ui-sidebar.content": {
		about: "",
		attributes: {},
	},
	"ui-sidebar.footer": {
		about: "",
		attributes: {},
	},
	"ui-switch.root": {
		about: "",
		attributes: {
			defaultChecked: "boolean",
			disabled: "boolean",
			checked: "boolean",
		},
	},
	"ui-switch.thumb": {
		about: "",
		attributes: {},
	},
	"ui-table.root": {
		about: "",
		attributes: {},
	},
	"ui-table.body": {
		about: "",
		attributes: {},
	},
	"ui-table.cell": {
		about: "",
		attributes: {
			align: "center | start | end. Inline alignment of the cell content. Use `end` for numbers.",
			measure: "TableCellMeasure. Use `nowrap` or a minimum width in `ch`. Renders `data-measure`.",
		},
	},
	"ui-table.cell-primary": {
		about: "",
		attributes: {},
	},
	"ui-table.cell-secondary": {
		about: "",
		attributes: {},
	},
	"ui-table.container": {
		about: "A `div` that scrolls wide tables sideways. It takes every prop and `ref`.",
		attributes: {
			fade: "boolean. Fades the table out at each edge with more to scroll to, in browsers with scroll-driven animations.",
		},
	},
	"ui-table.head": {
		about: "",
		attributes: {},
	},
	"ui-table.header-cell": {
		about: "",
		attributes: {
			align: "center | start | end. Inline alignment of the header text. Match the column's cells.",
			measure: "TableCellMeasure. Use `nowrap` or a minimum width in `ch`. Renders `data-measure`.",
		},
	},
	"ui-table.row": {
		about: "",
		attributes: {
			spannedEdges:
				"both | start | end. Edges that cells with `rowSpan` occupy from earlier rows. Keeps padding next to those cells.",
		},
	},
	"ui-tabs.root": {
		about: "",
		attributes: {
			orientation: '"horizontal". Only horizontal is supported.',
			defaultValue: "any",
		},
	},
	"ui-tabs.list": {
		about: "",
		attributes: {},
	},
	"ui-tabs.tab": {
		about: "",
		attributes: {
			disabled: "boolean",
		},
	},
	"ui-tabs.indicator": {
		about: "",
		attributes: {},
	},
	"ui-tabs.panel": {
		about: "",
		attributes: {},
	},
	"ui-text-reveal.root": {
		about: "Fades in streaming text letter by letter with the CSS Custom Highlight API. Append text as it arrives. Renders a `div` with `data-revealing` during the reveal.",
		attributes: {
			complete: "boolean. Set to `true` when the stream ends. The reveal finishes after the last letter appears.",
			from: "start | now. `now` animates only text that arrives after mount. `start` animates all the text.",
			handle:
				"TextRevealHandle. Pass a handle from `TextReveal.createHandle()` to resume after a remount. Without one, each mount starts a new reveal.",
		},
	},
	"ui-ticker.detail": {
		about: "Supporting text below the line. Renders a [ScrollArea](/components/scroll-area/) that grows to five lines. Screen readers skip it. Keep essential information and controls outside.",
		attributes: {},
	},
	"ui-ticker.end": {
		about: "A `span` for elapsed time or a chevron. Format the time yourself. Set `aria-hidden` when the item names the line so the name doesn't change every second.",
		attributes: {},
	},
	"ui-ticker.item": {
		about: "Renders a `span` with `data-semantic`. The newest item gets `data-current` and pulses when Root is active unless its semantic is `negative`. Only the visible item names the line.",
		attributes: {
			value: "string. Identifies the item, unique in its Ticker. `onValueChange` and the Line's state give it.",
			semantic:
				"neutral | negative. `negative` colors the item `semantic.color.text.negative`, such as a failed step.",
		},
	},
	"ui-ticker.line": {
		about: "Put `Ticker.Viewport` directly inside, followed by optional `Ticker.End`. Renders a `div` with `data-value`, `data-active`, and `data-turnable`. Use `render` to return a button for keyboard access.",
		attributes: {},
	},
	"ui-ticker.root": {
		about: "Holds `Ticker.Line` and optional `Ticker.Detail`. Renders a `div` with `data-active`. Keep the same `key` throughout a run.",
		attributes: {
			active:
				"boolean. Marks work in progress. Set to `false` in the update that renders the final item so screen readers announce it.",
			live: "boolean. Set to `false` when loading history so items appear without rolling.",
		},
	},
	"ui-tooltip.popup": {
		about: "",
		attributes: {},
	},
	"ui-tooltip.root": {
		about: "",
		attributes: {},
	},
	"ui-tooltip.trigger": {
		about: "",
		attributes: {},
	},
	"ui-container": {
		about: "",
		attributes: {
			width: "full | capped. `capped` limits content to 1216px; `full` removes the cap. Both keep the gutters.",
		},
	},
	"ui-blockquote": {
		about: "A quotation set apart from the surrounding text. Put `Text` and other blocks inside.",
		attributes: {},
	},
	"ui-button": {
		about: "Triggers an action, such as saving a form or opening a dialog. Renders `data-touch-press` while a finger is on it.",
		attributes: {
			hierarchy: "tertiary | primary | secondary. Visual emphasis. Use one `primary` button per view.",
			semantic: "neutral | negative | positive. `negative` for destructive actions, `positive` for confirming ones.",
			density: "compact | default. `compact` removes block padding but keeps the default target height.",
			iconStart: "an icon's name or words. Decorative icon before the label.",
			iconEnd: "an icon's name or words. Decorative icon after the label.",
			pending: "boolean. Disables the button while an action runs, keeps it focusable, and sets `aria-busy`.",
			disabled: "boolean",
		},
	},
	"ui-button-link": {
		about: "A link that looks like a Button, for navigation such as a call to action. Renders a plain `a` without a button role, and passes its props and ref through, so a router can wrap it.",
		attributes: {
			defaultChecked: "boolean",
			defaultValue: "string | number | readonly string[]",
			density: "compact | default. `compact` removes block padding but keeps the default target height.",
			hierarchy: "tertiary | primary | secondary. Visual emphasis. Use one `primary` button per view.",
			semantic: "neutral | negative | positive. `negative` for destructive actions, `positive` for confirming ones.",
			iconStart: "an icon's name or words. Decorative icon before the label.",
			iconEnd: "an icon's name or words. Decorative icon after the label.",
		},
	},
	"ui-card": {
		about: "A padded block for related content. Renders a `div` by default; render an `<a>` to make the whole card a link, which gets hover and focus styles.",
		attributes: {
			label: 'an icon\'s name or words. Names the metric, such as "Active projects". Ignored when `children` is set.',
			value: "an icon's name or words. The metric, such as a count. Ignored when `children` is set.",
			description: "an icon's name or words. Supporting text below the metric. Ignored when `children` is set.",
			padded: "boolean. Adds inner padding. Set `false` for edge-to-edge content.",
		},
	},
	"ui-code-snippet": {
		about: "Long lines scroll left to right. The outer `div` carries `data-code-snippet` for spacing in Prose.",
		attributes: {
			actions:
				"an icon's name or words. Controls such as `CopyButton`. With a header, they stay visible opposite the language name.",
			languageName:
				"string. Display name above the code, such as `TypeScript`. `CodeSnippet` trims whitespace and omits the header if the name is missing or blank.",
			fade: "boolean. Fades the edges where more code is out of view.",
			variant: "line | block. Use `line` for a single command beside a button.",
		},
	},
	"ui-highlighted-code": {
		about: "Renders highlighted lines inside a `CodeSnippet`, on the server or in the browser.",
		attributes: {
			lines: "HighlightedLines. One array of tokens per line. `HighlightedCode` inserts the line breaks.",
		},
	},
	"ui-copy-button": {
		about: "",
		attributes: {
			"aria-label": 'string. Defaults to "Copy" when the button shows only the icon.',
			density: "compact | default. Defaults to `compact` without text, `default` with it.",
			icon: "an icon's name or words. Icon before copying, replaced by a check or an error icon. Defaults to the copy icon.",
			copiedLabel: "string. Announced after a successful copy.",
			errorLabel: "string. Announced when copying fails.",
			"data-elanor":
				"string. More `enhance` names for the button, space-separated; they run after the copy button's own.",
			"data-elanor-copy-link":
				"string. A link the behavior copies as an absolute URL on static pages, for a `value` that is a function.",
			disabled: "boolean",
			hierarchy: "tertiary | primary | secondary. Visual emphasis. Use one `primary` button per view.",
		},
	},
	"ui-control-and-label": {
		about: "",
		attributes: {
			label: "an icon's name or words. Visible label, associated with the control.",
			description: "an icon's name or words. Help text below the control.",
			error: "an icon's name or words. Message shown when the control fails native validation.",
			disabled: "boolean",
		},
	},
	"ui-emphasis": {
		about: "Stressed emphasis within running text.",
		attributes: {},
	},
	"ui-form": {
		about: "Validates its Fields together on submit and focuses the first invalid one.",
		attributes: {},
	},
	"ui-heading": {
		about: "",
		attributes: {
			variant: "app | marketing. Heading style: `app` for app UI, `marketing` for promotional pages.",
			size: 'HeadingSize | "display". Visual size, from `1` (largest) to `6`, one per `semantic.typography.heading.app` style.',
			level: "HeadingLevel. Heading level. Follow the page outline; `level` doesn't change the size.",
		},
	},
	"ui-icon-button": {
		about: "A button that shows only an icon. Needs an `aria-label`. Renders `data-density`, `data-hierarchy`, `data-semantic`, `data-touch-press` while a finger is on it, and `data-icon-button`, through which containers style it.",
		attributes: {
			density:
				"compact | default. `compact`, the default, fits the fill to the icon; `default` is the medium size, as tall as a default Button.",
			hierarchy: "tertiary | primary | secondary. Visual emphasis. Use one `primary` button per view.",
			semantic:
				"neutral | information | negative | positive. The hue of the icon and the fill. `neutral`, the default, is the interface's own.",
			disabled: "boolean",
		},
	},
	"ui-image": {
		about: 'A centered image that scales down to fit its container and keeps its aspect ratio. Defaults to `decoding="async"`.',
		attributes: {
			alt: "string. Describe the image, or pass an empty string when it is decorative.",
		},
	},
	"ui-inline-code": {
		about: "Code within running text. Renders `code` by default.",
		attributes: {
			variant: "soft | plain. Visual treatment. `plain` removes the fill.",
		},
	},
	"ui-input": {
		about: "",
		attributes: {
			type: "text | tel | url | email | password. Defaults to `text`. Unsupported types throw an error. Use `Search` for search fields.",
			defaultValue: "string | number | readonly string[]",
			disabled: "boolean",
			checked: "boolean",
			placeholder: "string",
		},
	},
	"ui-keyboard-key": {
		about: "A single key, on its own or inside a `KeyboardShortcut`.",
		attributes: {},
	},
	"ui-keyboard-shortcut": {
		about: "A key combination. Put `KeyboardKey`s inside, with the separator as text, such as `<KeyboardKey>Ctrl</KeyboardKey>+<KeyboardKey>C</KeyboardKey>`.",
		attributes: {},
	},
	"ui-link": {
		about: "Renders an `a` with `data-variant`. Pass `href` for navigation.",
		attributes: {
			variant: "inherit | default. Defaults to `default`. Use `inherit` for captions or metadata.",
		},
	},
	"ui-linked-heading": {
		about: "A heading followed by a button that copies the heading's link and moves the page to it. The button shows on hover, on keyboard focus, after a tap or click on the heading, and while it confirms a copy.",
		attributes: {
			variant: "app | marketing. Heading style: `app` for app UI, `marketing` for promotional pages.",
			size: 'HeadingSize | "display". Visual size, from `1` (largest) to `6`, one per `semantic.typography.heading.app` style.',
			level: "HeadingLevel. Heading level. Follow the page outline; `level` doesn't change the size.",
			id: "string. Unique, stable ID for the link target.",
			linkLabel: 'string. Accessible name of the link button, such as "Copy link to Billing".',
			copiedLabel: 'string. Copy confirmation. Defaults to "Link copied."',
			"data-elanor":
				"string. Space-separated `enhance` names to run after the linked heading behavior on the wrapper.",
		},
	},
	"ui-mention": {
		about: "A person or agent in text. Include the `@` in the name. Renders a `span` with `data-mention`, centered on the line. Names wider than 75% of the container end in an ellipsis.",
		attributes: {},
	},
	"ui-prose": {
		about: 'Applies prose typography and `semantic.dimension.space.flow` spacing between blocks. Renders a `div` with `data-text-context="prose"` by default.',
		attributes: {},
	},
	"ui-search": {
		about: "",
		attributes: {
			type: "search | text. Native input type. Defaults to `search`.",
			icon: "an icon's name or words. Decorative icon before the input. Defaults to a search icon.",
			endAdornment: "an icon's name or words. Content after the input, such as a clear button.",
			rootClassName: "string. Styles the wrapper. `className` styles the input.",
			density: "compact | default. `compact` removes block padding but keeps the default target height.",
			defaultValue: "string | number | readonly string[]",
			disabled: "boolean",
			checked: "boolean",
			placeholder: "string",
		},
	},
	"ui-selection-control-and-label": {
		about: "",
		attributes: {
			control: "an icon's name or words. A Checkbox, Radio, or Switch.",
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
		},
	},
	"ui-separator": {
		about: "",
		attributes: {},
	},
	"ui-skeleton": {
		about: "Covers content that is still loading with a placeholder of its size. Renders a `span` by default.",
		attributes: {
			loading: "boolean. Covers the content with a placeholder of the same size.",
		},
	},
	"ui-skeleton-text": {
		about: "Placeholder lines in the size of the surrounding text, each a bar as tall as its capitals. Renders a `span` by default.",
		attributes: {
			lines: "number. Number of placeholder lines.",
		},
	},
	"ui-social-login": {
		about: "",
		attributes: {
			icon: "an icon's name or words. The provider's logo, before the label.",
		},
	},
	"ui-stack": {
		about: "",
		attributes: {
			direction: "row | column. Main axis: `column` stacks vertically, `row` horizontally.",
			gap: "small | auto | xxSmall | xSmall | medium | large | xLarge. Space between children. `auto` puts free space between them, at least the `medium` gap.",
			align: "center | start | end | stretch. Cross-axis alignment. `stretch` makes children fill the cross axis.",
			wrap: "nowrap | wrap. Whether children wrap onto new lines when space runs out.",
		},
	},
	"ui-strong": {
		about: "Text of strong importance within running text.",
		attributes: {},
	},
	"ui-text-area": {
		about: "",
		attributes: {
			monospace: "boolean. Uses the code typeface, for input such as JSON or configuration.",
			defaultValue: "string | number | readonly string[]",
			defaultChecked: "boolean",
			disabled: "boolean",
			placeholder: "string",
		},
	},
	"ui-text": {
		about: "",
		attributes: {},
	},
};

export const ROAM_ICONS: readonly string[] = [
	"Add",
	"Apps",
	"Archive",
	"ArrowBack",
	"ArrowDownward",
	"ArrowUpward",
	"AutoAwesome",
	"Bolt",
	"Build",
	"CalendarMonth",
	"CallSplit",
	"ChatBubble",
	"Check",
	"ChevronLeft",
	"ChevronRight",
	"Close",
	"CloseSmall",
	"Cloud",
	"CloudOff",
	"CloudSync",
	"Code",
	"Compress",
	"Computer",
	"DataObject",
	"Delete",
	"Description",
	"DockToRight",
	"Download",
	"Draft",
	"Draw",
	"Edit",
	"EditSquare",
	"Error",
	"ExpandLess",
	"ExpandMore",
	"Folder",
	"FolderOpen",
	"Forum",
	"Group",
	"History",
	"Home",
	"HowToVote",
	"Image",
	"Inbox",
	"Info",
	"InkEraser",
	"Keep",
	"KeepOff",
	"Key",
	"Keyboard",
	"KeyboardArrowDown",
	"KeyboardCommandKey",
	"Lan",
	"Layers",
	"Link",
	"Lock",
	"Logout",
	"Memory",
	"Menu",
	"MenuBook",
	"Monitoring",
	"MoreHoriz",
	"MoveUp",
	"Neurology",
	"OpenInFull",
	"OpenInNew",
	"Person",
	"PersonAdd",
	"PersonRemove",
	"PlugConnect",
	"Policy",
	"Public",
	"PublishedWithChanges",
	"Redo",
	"Refresh",
	"Reply",
	"RestartAlt",
	"Search",
	"Settings",
	"SettingsEthernet",
	"Shapes",
	"SmartToy",
	"Steps",
	"StopCircle",
	"SubdirectoryArrowRight",
	"TaskAlt",
	"Terminal",
	"Title",
	"Unarchive",
	"Undo",
	"UploadFile",
	"ViewAgenda",
	"ViewColumn2",
	"Visibility",
	"VisibilityOff",
	"Warning",
];
