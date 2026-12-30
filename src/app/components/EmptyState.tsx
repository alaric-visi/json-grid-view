import { SAMPLES } from '../model/samples';

export function EmptyState({ onLoadSample }: { onLoadSample: (id: string) => void }) {
    return (
        <div className="empty-card">
            <h3 className="empty-title">Read JSON as <span className="underlined">tables and cards</span></h3>
            <p className="empty-subtitle">Paste JSON, open a file, or load a sample to see the grid here.</p>
            <ol className="empty-steps">
                <li>Paste JSON, JSON Lines or a page's HTML source</li>
                <li>Sort, search and open the parts you need</li>
                <li>Copy a path, or export any list as CSV</li>
            </ol>
            <div className="samples">
                <p className="samples-label">Or start with a sample</p>
                <ul className="sample-list">
                    {SAMPLES.map((sample) => (
                        <li key={sample.id}>
                            <button type="button" className="sample-chip" onClick={() => onLoadSample(sample.id)}>{sample.label}</button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
