import { useState } from 'react';
import { motion } from 'framer-motion';
import { OperatorLogo } from '@/Components/Landing/Illustrations';
import { Eyebrow, RevealWords, Section, reveal } from '@/Components/Landing/Frame';
import AfricaMap from '@/Components/Landing/AfricaMap';

// Les 11 pays ouverts (config/payments.php, Mercy Pay) : inscription, boutique et paiements dans la devise locale.
export const COUNTRIES = [
    { code: 'cm', name: 'Cameroun', currency: 'XAF', region: 'centre', ops: ['MTN', 'ORANGE'], live: true },
    { code: 'cg', name: 'Congo', currency: 'XAF', region: 'centre', ops: ['MTN', 'AIRTEL'], live: true },
    { code: 'cd', name: 'RD Congo', currency: 'CDF', region: 'centre', ops: ['MPESA', 'AIRTEL', 'ORANGE'], live: true },
    { code: 'ci', name: 'Côte d’Ivoire', currency: 'XOF', region: 'ouest', ops: ['MTN', 'ORANGE'], live: true },
    { code: 'sn', name: 'Sénégal', currency: 'XOF', region: 'ouest', ops: ['ORANGE', 'FREE'], live: true },
    { code: 'bj', name: 'Bénin', currency: 'XOF', region: 'ouest', ops: ['MTN', 'MOOV'], live: true },
    { code: 'gh', name: 'Ghana', currency: 'GHS', region: 'ouest', ops: ['MTN', 'TELECEL', 'AIRTELTIGO'], live: true },
    { code: 'sl', name: 'Sierra Leone', currency: 'SLE', region: 'ouest', ops: ['ORANGE'], live: true },
    { code: 'rw', name: 'Rwanda', currency: 'RWF', region: 'est', ops: ['MTN', 'AIRTEL'], live: true },
    { code: 'ug', name: 'Ouganda', currency: 'UGX', region: 'est', ops: ['MTN', 'AIRTEL'], live: true },
    { code: 'zm', name: 'Zambie', currency: 'ZMW', region: 'est', ops: ['MTN', 'AIRTEL'], live: true },
];

export const OPERATOR_NAMES = {
    MTN: 'MTN Mobile Money', ORANGE: 'Orange Money', AIRTEL: 'Airtel Money', MOOV: 'Moov Money', MPESA: 'M-Pesa',
    FREE: 'Free Money', TELECEL: 'Telecel Cash', AIRTELTIGO: 'AirtelTigo Money',
};

const GROUPS = [
    ['Afrique centrale', COUNTRIES.filter((c) => c.region === 'centre')],
    ['Afrique de l’Ouest', COUNTRIES.filter((c) => c.region === 'ouest')],
    ['Afrique de l’Est et australe', COUNTRIES.filter((c) => c.region === 'est')],
];

function Row({ c, active, onHover }) {
    const on = active === c.code;
    return (
        <li>
            <button type="button" onMouseEnter={() => onHover(c.code)} onFocus={() => onHover(c.code)} onClick={() => onHover(c.code)}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${on ? 'bg-[#FFCC00]/[0.08]' : 'hover:bg-white/[0.03]'}`}>
                <img src={`/images/flags/${c.code}.svg`} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/10" />
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-white">{c.name}</span>
                    <span className="block truncate text-[12px] text-white/50">{c.ops.map((op) => OPERATOR_NAMES[op]).join(' · ')}</span>
                </span>
                <span className="hidden gap-1 sm:flex">{c.ops.map((op) => <OperatorLogo key={op} op={op} className="h-6 w-6" />)}</span>
                <span className="w-10 shrink-0 text-right text-[12px] tabular-nums text-white/40">{c.currency}</span>
            </button>
        </li>
    );
}

function MapPanel({ active, onHover }) {
    return (
        <div className="rounded-[28px] border border-white/[0.08] bg-white/[0.02] p-4 sm:p-8">
            <AfricaMap dark countries={COUNTRIES} active={active} onHover={onHover} className="mx-auto w-full max-w-[560px]" />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4 text-[13px] text-white/60">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#FFCC00]" /> {COUNTRIES.length} pays ouverts</span>
                <span className="text-[12px] text-white/35">Carte indicative</span>
            </div>
        </div>
    );
}

export default function Countries() {
    const [active, setActive] = useState('cm');

    return (
        <Section id="pays" dark className="bg-[#0F0F0E] py-24 text-white sm:py-32">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
                <div className="min-w-0">
                    <Eyebrow dark>Pays</Eyebrow>
                    <RevealWords text="Onze pays, une seule plateforme" className="mt-4 text-[36px] font-medium leading-[1.05] tracking-[-0.03em] text-white sm:text-[52px]" />
                    <motion.p {...reveal(0.15)} className="mt-5 max-w-[520px] text-[17px] leading-relaxed text-white/60">
                        Biolinko est ouvert aux vendeurs de onze pays d’Afrique centrale, de l’Ouest et de l’Est. Chaque boutique vend dans sa devise, avec les opérateurs Mobile Money de son pays.
                    </motion.p>

                    {/* Mobile : la carte entre le texte et la liste */}
                    <motion.div {...reveal(0.15)} className="mt-8 lg:hidden"><MapPanel active={active} onHover={setActive} /></motion.div>

                    <motion.div {...reveal(0.2)} className="mt-10 space-y-6">
                        {GROUPS.map(([label, list]) => (
                            <div key={label}>
                                <p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-white/60">
                                    <span className="h-2 w-2 rounded-full bg-[#4ADE80]" /> {label}
                                </p>
                                <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-[#FFCC00]/30">
                                    {list.map((c) => <Row key={c.code} c={c} active={active} onHover={setActive} />)}
                                </ul>
                            </div>
                        ))}
                    </motion.div>
                </div>

                <motion.div {...reveal(0.1)} className="hidden min-w-0 lg:sticky lg:top-24 lg:block lg:self-start">
                    <MapPanel active={active} onHover={setActive} />
                </motion.div>
            </div>
        </Section>
    );
}
