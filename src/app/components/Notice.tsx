import { NoticeLine } from '../model/importers';
import { Icon } from './Icon';

/** What an import did, kept on screen until dismissed. */
export function Notice({ lines, onDismiss }: { lines: NoticeLine[]; onDismiss: () => void }) {
    return (
        <div className="notice" role="status">
            <div>
                {lines.map((line) => (
                    <p key={line.text} className={line.tone === 'warning' ? 'notice-warning' : undefined}>{line.text}</p>
                ))}
            </div>
            <button type="button" className="icon-button" aria-label="Dismiss" onClick={onDismiss}>
                <Icon name="close" />
            </button>
        </div>
    );
}
