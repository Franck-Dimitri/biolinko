import { createInertiaApp } from '@inertiajs/react';
import createServer from '@inertiajs/react/server';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import ReactDOMServer from 'react-dom/server';
import { route } from '../../vendor/tightenco/ziggy';
import { configureStoreUrls } from '@/Components/Storefront/storeUrl';
import { currencyFromPage, setCurrency } from '@/money';
import { setCountries } from '@/phone';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createServer((page) =>
    createInertiaApp({
        page,
        render: ReactDOMServer.renderToString,
        // Titres de référencement (« … | … ») déjà complets : pas de suffixe
    title: (title) => (!title ? appName : title.includes(' | ') ? title : `${title} - ${appName}`),
        resolve: (name) =>
            resolvePageComponent(
                `./Pages/${name}.jsx`,
                import.meta.glob('./Pages/**/*.jsx'),
            ),
        setup: ({ App, props }) => {
            configureStoreUrls(page.props.site);
            setCurrency(currencyFromPage(page.props));
            setCountries(page.props.countries, page.props.store?.country || page.props.storeCountry);
            global.route = (name, params, absolute) =>
                route(name, params, absolute, {
                    ...page.props.ziggy,
                    location: new URL(page.props.ziggy.location),
                });

            return <App {...props} />;
        },
    }),
    // Port configurable : plusieurs sites SSR cohabitent sur le serveur (INERTIA_SSR_PORT, 13714 par défaut)
    { port: Number(process.env.INERTIA_SSR_PORT) || 13714 },
);
