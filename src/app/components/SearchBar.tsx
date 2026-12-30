import { KeyboardEvent, RefObject } from 'react';
import { GridSearch } from '../hooks/useGridSearch';
import { Icon } from './Icon';

export function SearchBar({ search, inputRef }: { search: GridSearch; inputRef: RefObject<HTMLInputElement> }) {
    const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            search.step(e.shiftKey ? -1 : 1);
        } else if (e.key === 'Escape') {
            search.setQuery('');
        }
    };

    return (
        <div className="search-bar" role="search">
            <div className="input-with-icon">
                <Icon name="search" size={16} />
                <input
                    ref={inputRef}
                    type="search"
                    className="field"
                    value={search.query}
                    onChange={(e) => search.setQuery(e.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder="Search keys and values"
                    aria-label="Search keys and values"
                    aria-keyshortcuts="/"
                />
                {search.query === '' && <kbd className="kbd-hint" aria-hidden="true">/</kbd>}
            </div>
            <span className="search-summary" aria-live="polite">{search.summary}</span>
            <button type="button" className="icon-button" aria-label="Previous match" disabled={!search.hasMatches} onClick={() => search.step(-1)}>
                <Icon name="up" />
            </button>
            <button type="button" className="icon-button" aria-label="Next match" disabled={!search.hasMatches} onClick={() => search.step(1)}>
                <Icon name="down" />
            </button>
        </div>
    );
}
