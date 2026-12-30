/** Which slice of a long object or list is on screen, and how the pager buttons move it. */

/** Rows shown per object or list before a "Show more" row. */
export const PAGE_SIZE = 100;
/** Longest list that offers a "Show all" button. */
export const SHOW_ALL_LIMIT = 5000;

export interface PageWindow {
    start: number;
    count: number;
}

export const FIRST_PAGE: PageWindow = { start: 0, count: PAGE_SIZE };

export type PageAction = 'more' | 'earlier' | 'first' | 'all';

const PAGE_MOVES: Record<PageAction, (page: PageWindow) => PageWindow> = {
    more: ({ start, count }) => ({ start, count: count + PAGE_SIZE }),
    earlier: ({ start, count }) => {
        const newStart = Math.max(0, start - PAGE_SIZE);
        return { start: newStart, count: count + (start - newStart) };
    },
    first: () => FIRST_PAGE,
    all: () => ({ start: 0, count: Infinity }),
};

export const isPageAction = (action: string): action is PageAction => Object.hasOwn(PAGE_MOVES, action);

export const movePage = (page: PageWindow, action: PageAction): PageWindow => PAGE_MOVES[action](page);

/** The page that holds a position, so far-away rows don't render everything before them. */
export const pageContaining = (position: number): PageWindow => ({
    start: Math.floor(position / PAGE_SIZE) * PAGE_SIZE,
    count: PAGE_SIZE,
});

export const isInPage = ({ start, count }: PageWindow, position: number): boolean =>
    position >= start && position < start + count;

export const pageSlice = <T>({ start, count }: PageWindow, items: T[]): T[] => items.slice(start, start + count);
