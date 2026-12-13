import { usePage } from '@inertiajs/react';

// Drapeau rond d'un pays (public/images/flags/<code>.svg), avec son nom au survol.
export default function Flag({ code, className = 'h-4 w-4', title }) {
    const { countries = [] } = usePage().props;
    const key = String(code || 'CM').toUpperCase();
    const name = title ?? countries.find((c) => c.code === key)?.name ?? key;
    return <img src={`/images/flags/${key.toLowerCase()}.svg`} alt={name} title={name} className={`inline-block shrink-0 rounded-full object-cover ring-1 ring-black/10 ${className}`} />;
}
