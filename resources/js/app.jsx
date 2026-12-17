import '../css/app.css';
import './bootstrap';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { configureStoreUrls } from '@/Components/Storefront/storeUrl';
import CookieBanner from '@/Components/CookieBanner';
import ManagingBanner from '@/Components/ManagingBanner';
import { configureConsent } from '@/Components/consent';
import { router } from '@inertiajs/react';
import { currencyFromPage, setCurrency } from '@/money';
import { setCountries } from '@/phone';
import { startPwa } from '@/pwa';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    // Titres de référencement (« … | … ») déjà complets : pas de suffixe
    title: (title) => (!title ? appName : title.includes(' | ') ? title : `${title} - ${appName}`),
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob('./Pages/**/*.jsx'),
        ),
    setup({ el, App, props }) {
        configureStoreUrls(props.initialPage?.props?.site);
        configureConsent(props.initialPage?.props?.site);
        // Devise des montants affichés : réglée avant chaque rendu de page
        setCurrency(currencyFromPage(props.initialPage?.props));
        setCountries(props.initialPage?.props?.countries, props.initialPage?.props?.store?.country || props.initialPage?.props?.storeCountry);
        router.on('navigate', (event) => {
            const pageProps = event.detail.page.props;
            setCurrency(currencyFromPage(pageProps));
            setCountries(null, pageProps?.store?.country || pageProps?.storeCountry);
        });
        if (import.meta.env.SSR) {
            hydrateRoot(el, <App {...props} />);
            return;
        }

        startPwa();
        createRoot(el).render(<><App {...props} /><CookieBanner initialPage={props.initialPage} /><ManagingBanner initialPage={props.initialPage} /></>);
    },
    progress: {
        color: '#F59E0B',
        includeCSS: true,
        showSpinner: false,
        delay: 200,
    },
});
