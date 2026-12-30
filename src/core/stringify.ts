
import { JsonValue, LosslessNumber } from './types';

/** Like JSON.stringify(value, null, indent), but writes LosslessNumbers exactly. */
export function stringifyJson(value: JsonValue, indent: number | string = 2): string {
    const unit = typeof indent === 'number' ? ' '.repeat(indent) : indent;
    const out: string[] = [];

    const write = (v: JsonValue, current: string): void => {
        if (v === null || v === undefined) { out.push('null'); return; }
        switch (typeof v) {
            case 'string': out.push(JSON.stringify(v)); return;
            case 'number': out.push(Number.isFinite(v) ? String(v) : 'null'); return;
            case 'boolean': out.push(v ? 'true' : 'false'); return;
        }
        if (v instanceof LosslessNumber) { out.push(v.raw); return; }

        const inner = current + unit;
        if (Array.isArray(v)) {
            if (v.length === 0) { out.push('[]'); return; }
            out.push('[');
            for (let i = 0; i < v.length; i++) {
                if (i) out.push(',');
                if (unit) out.push('\n', inner);
                write(v[i], inner);
            }
            if (unit) out.push('\n', current);
            out.push(']');
            return;
        }

        const keys = Object.keys(v);
        if (keys.length === 0) { out.push('{}'); return; }
        out.push('{');
        keys.forEach((key, i) => {
            if (i) out.push(',');
            if (unit) out.push('\n', inner);
            out.push(JSON.stringify(key), unit ? ': ' : ':');
            write(v[key], inner);
        });
        if (unit) out.push('\n', current);
        out.push('}');
    };

    write(value, '');
    return out.join('');
}
