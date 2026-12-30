import { FaChevronLeft, FaChevronRight } from 'react-icons/fa6';
import { useLanguage } from '../../i18n/LanguageContext.jsx';

function ServerPage({ data, children }) {
    const { t } = useLanguage();
    const { page, setPage, hasMore, loading, error, refresh } = data;
    if (error) {
        return (
            <p className="server-list__empty" role="alert">
                {t('common.error')} <button type="button" className="btn-push btn-push-gray" onClick={refresh}>{t('common.retry')}</button>
            </p>
        );
    }
    if (loading) return <p className="server-list__empty" role="status">{t('common.loading')}…</p>;
    return (
        <>
            {children}
            {(page > 1 || hasMore) && (
                <div className="server-pagination">
                    <button type="button" className="btn-push btn-push-gray" aria-label={t('salons.previousPage')}
                        disabled={page === 1} onClick={() => setPage(page - 1)}>
                        <FaChevronLeft aria-hidden="true" />
                    </button>
                    <span aria-live="polite">{t('salons.page', { page })}</span>
                    <button type="button" className="btn-push btn-push-gray" aria-label={t('salons.nextPage')}
                        disabled={!hasMore} onClick={() => setPage(page + 1)}>
                        <FaChevronRight aria-hidden="true" />
                    </button>
                </div>
            )}
        </>
    );
}

export default ServerPage;
