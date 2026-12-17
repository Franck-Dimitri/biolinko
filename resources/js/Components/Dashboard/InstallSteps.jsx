/** Guide d'installation en images : un petit téléphone dessiné par étape, une phrase courte dessous. */
const INK = '#141412';
const LINE = '#DAD8D0';
const SUN = '#FFCC00';

function Phone({ children }) {
    return (
        <svg viewBox="0 0 96 120" className="h-auto w-full" aria-hidden="true">
            <rect x="1" y="1" width="94" height="118" rx="14" fill="#fff" stroke={LINE} strokeWidth="2" />
            {children}
        </svg>
    );
}
const Page = () => (
    <>
        <rect x="12" y="14" width="30" height="6" rx="3" fill={INK} />
        <rect x="12" y="28" width="72" height="26" rx="6" fill="#F2F1EC" />
        <rect x="12" y="60" width="33" height="18" rx="5" fill="#F2F1EC" /><rect x="51" y="60" width="33" height="18" rx="5" fill="#F2F1EC" />
    </>
);
const Halo = ({ x, y, r = 13 }) => <circle cx={x} cy={y} r={r} fill={SUN} />;
const Share = ({ x, y }) => (
    <g transform={`translate(${x - 7} ${y - 9})`} fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 7H2v10h10V7h-2" /><path d="M7 11V1M4 4l3-3 3 3" />
    </g>
);
const Plus = ({ x, y }) => <path d={`M${x - 4} ${y}h8M${x} ${y - 4}v8`} stroke={INK} strokeWidth="1.8" strokeLinecap="round" />;
const Sheet = ({ children }) => (<><Page /><rect x="6" y="58" width="84" height="56" rx="10" fill="#fff" stroke={LINE} strokeWidth="1.5" /><rect x="14" y="66" width="46" height="5" rx="2.5" fill="#E9E7E0" />{children}</>);
const Row = ({ y }) => (<><rect x="12" y={y} width="72" height="18" rx="6" fill={SUN} /><rect x="18" y={y + 7} width="38" height="4" rx="2" fill={INK} /><rect x="69" y={y + 4} width="10" height="10" rx="3" fill="none" stroke={INK} strokeWidth="1.5" /><Plus x={74} y={y + 9} /></>);

const ShareTap = () => <Phone><Page /><path d="M6 92h84" stroke={LINE} strokeWidth="1.5" /><Halo x={48} y={104} /><Share x={48} y={104} /></Phone>;
const MenuTap = () => <Phone><Page /><Halo x={78} y={17} r={11} />{[12, 17, 22].map((y) => <circle key={y} cx="78" cy={y} r="1.8" fill={INK} />)}</Phone>;
const AddTap = () => <Phone><Sheet><Row y={78} /><rect x="14" y="102" width="34" height="4" rx="2" fill="#E9E7E0" /></Sheet></Phone>;
const Home = () => (
    <Phone>
        {[[14, 18], [38, 18], [62, 18], [14, 44], [62, 44]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="20" height="20" rx="6" fill="#F2F1EC" />)}
        <rect x="34" y="40" width="28" height="28" rx="8" fill={SUN} />
        <image href="/images/pwa/icon-192.png" x="34" y="40" width="28" height="28" />
        <rect x="36" y="74" width="24" height="4" rx="2" fill={INK} />
    </Phone>
);
const Copy = () => <Phone><Page /><rect x="12" y="86" width="72" height="20" rx="10" fill="#F2F1EC" /><rect x="20" y="94" width="38" height="4" rx="2" fill={INK} /><Halo x={74} y={96} r={10} /><path d="M71 93h6v6h-6z" fill="none" stroke={INK} strokeWidth="1.6" /></Phone>;
const Browser = () => <Phone><Page /><circle cx="48" cy="60" r="22" fill={SUN} /><circle cx="48" cy="60" r="13" fill="none" stroke={INK} strokeWidth="2" /><path d="M54 54l-4 9-8 3 4-9z" fill={INK} /></Phone>;

const GUIDES = {
    ios: [[ShareTap, 'Touchez Partager'], [AddTap, '« Sur l’écran d’accueil »'], [Home, 'Ouvrez Biolinko']],
    android: [[MenuTap, 'Touchez les 3 points'], [AddTap, '« Ajouter à l’écran d’accueil »'], [Home, 'Ouvrez Biolinko']],
    inapp: [[Copy, 'Copiez le lien'], [Browser, 'Collez-le dans Chrome ou Safari'], [Home, 'Puis installez']],
};

export default function InstallSteps({ mode }) {
    return (
        <ol className="mt-4 grid grid-cols-3 gap-2.5">
            {(GUIDES[mode] || GUIDES.android).map(([Art, text], i) => (
                <li key={text} className="min-w-0 text-center">
                    <div className="rounded-2xl bg-[#F6F5F1] px-3 pb-3 pt-3"><Art /></div>
                    <p className="mt-2 text-[12.5px] leading-snug text-[#141412]"><span className="font-semibold">{i + 1}.</span> {text}</p>
                </li>
            ))}
        </ol>
    );
}
