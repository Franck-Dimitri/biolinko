import { useId } from 'react';
import { motion } from 'framer-motion';

/** Courbe des ventes (une valeur par jour), remplie en dégradé. Plate et grise s'il n'y a aucune vente. */
export default function Sparkline({ points = [], color = '#141412', className = 'h-12 w-full', title }) {
    const id = useId().replace(/:/g, '');
    const values = points.map((p) => Number(p.total) || 0);
    const max = Math.max(...values, 0);
    const W = 100; const H = 32;
    const xy = values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * W : 0, max ? H - 2 - (v / max) * (H - 6) : H - 2]);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
    const stroke = max ? color : '#D4D3CD';

    return (
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} role="img" aria-label={title}>
            {title && <title>{title}</title>}
            <defs>
                <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={stroke} stopOpacity={max ? 0.18 : 0} />
                    <stop offset="100%" stopColor={stroke} stopOpacity="0" />
                </linearGradient>
            </defs>
            {xy.length > 1 && <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#g${id})`} />}
            {xy.length > 1 && (
                <motion.path d={line} fill="none" stroke={stroke} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
            )}
        </svg>
    );
}
