import ServerList from './ServerList.jsx';
import ServerPage from './ServerPage.jsx';
import { useServerPage } from '../../hooks/useServerPage.js';
import { useLanguage } from '../../i18n/LanguageContext.jsx';

function PublicServerList() {
    const { t } = useLanguage();
    const data = useServerPage('public');
    return (
        <ServerPage data={data}>
            <ServerList servers={data.servers} emptyMessage={t('salons.publicEmpty')} />
        </ServerPage>
    );
}

export default PublicServerList;
