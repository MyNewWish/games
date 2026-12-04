import type { Ref } from 'react';
import { strings } from '../strings';
import { NoResultsIcon, SearchIcon } from './icons';

/** The search box: in the header on wider screens, full width under the title on phones. */
export function SearchBox({
  value,
  onChange,
  inHeader,
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  inHeader: boolean;
  inputRef: Ref<HTMLInputElement>;
}) {
  return (
    <label
      className={`flex items-center gap-2.5 rounded-xl border border-line px-3.5 text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${
        inHeader ? 'h-11 w-[360px] bg-bg' : 'h-12 bg-surface'
      }`}
    >
      <SearchIcon />
      <input
        ref={inputRef}
        type="search"
        aria-label={strings.searchGames}
        placeholder={strings.searchGames}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className={`min-w-0 flex-1 bg-transparent text-ink outline-none ${
          inHeader ? '' : 'text-base'
        }`}
      />
    </label>
  );
}

/** Tag chips: one at a time, "All" clears the tag. Scroll sideways on phones. */
export function TagChips({
  tags,
  selected,
  onSelect,
}: {
  tags: readonly string[];
  selected: string | undefined;
  onSelect: (tag: string | undefined) => void;
}) {
  const chips: [string, string | undefined][] = [
    [strings.allTags, undefined],
    ...tags.map((tag): [string, string] => [tag, tag]),
  ];
  return (
    <div
      role="group"
      aria-label={strings.filterByTag}
      className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {chips.map(([label, tag]) => (
        <button
          key={label}
          type="button"
          aria-pressed={tag === selected}
          onClick={() => {
            onSelect(tag);
          }}
          className="h-9 flex-none cursor-pointer rounded-full border border-line bg-surface px-3.5 text-sm font-medium text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function NoResults({ onClear }: { onClear: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-14 text-center"
    >
      <NoResultsIcon className="text-muted" />
      <p className="font-display text-xl font-semibold">{strings.noResults}</p>
      <p className="text-muted">{strings.noResultsDetail}</p>
      <button
        type="button"
        onClick={onClear}
        className="h-11 cursor-pointer rounded-xl bg-accent px-5 font-semibold text-on-accent"
      >
        {strings.clearFilters}
      </button>
    </div>
  );
}
