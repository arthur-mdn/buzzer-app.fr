import { FaArrowUpRightFromSquare } from 'react-icons/fa6';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { BLINDSET_BUZZER_URL } from '../i18n/seoMeta.js';

export default function BlindSetNotice({ heading: Heading = 'h2' }) {
    const { t } = useLanguage();

    return (
        <section className="blindset-notice">
            <Heading className="blindset-notice__title">
                <img src="/blindset-studio.webp" alt="" width="44" height="44" />
                <span>{t('blindset.title')}</span>
            </Heading>
            <p>{t('blindset.integration')}</p>
            <p>{t('blindset.maintenance')}</p>
            <a className="blindset-link" href={BLINDSET_BUZZER_URL} target="_blank" rel="noopener noreferrer">
                {t('blindset.link')}
                <FaArrowUpRightFromSquare aria-hidden="true" />
            </a>
        </section>
    );
}
