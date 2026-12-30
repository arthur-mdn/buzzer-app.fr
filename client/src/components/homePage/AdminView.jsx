import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaChevronRight, FaEye, FaPlug, FaShieldHalved, FaUser, FaUserGroup } from 'react-icons/fa6';
import { useSocket } from '../../SocketContext.jsx';
import { useToken } from '../../TokenContext.jsx';
import { useUser } from '../../UserContext.jsx';
import config from '../../config.js';
import Modal from '../modal/Modal.jsx';
import BlasonServerViewer from '../host/BlasonServerViewer.jsx';
import ProfilePictureViewer from '../UserNameInput/ProfilePictureViewer.jsx';
import { useServerPage } from '../../hooks/useServerPage.js';
import ServerPage from './ServerPage.jsx';
import { useLanguage } from '../../i18n/LanguageContext.jsx';
import { formatDateParts } from '../../i18n/formatDate.js';

function formatConnectedSince(connectedAt, t) {
    if (!connectedAt) {
        return '-';
    }
    const seconds = Math.max(0, Math.floor((Date.now() - connectedAt) / 1000));
    if (seconds < 60) {
        return t('admin.durationSeconds', { s: seconds });
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
        return t('admin.durationMinutes', { m: minutes });
    }
    const hours = Math.floor(minutes / 60);
    return t('admin.durationHours', { h: hours, m: minutes % 60 });
}

function hasProfilePicture(picture) {
    return picture && (picture.smiley != null || picture.color);
}

function PlayerAvatar({ picture, size = '2.5rem' }) {
    if (!hasProfilePicture(picture)) {
        return (
            <span className="admin-avatar-placeholder" style={{ width: size, height: size }} aria-hidden="true">
                ?
            </span>
        );
    }
    return (
        <ProfilePictureViewer
            imageIndex={picture.smiley}
            imageColor={picture.color}
            size={size}
        />
    );
}

function AdminView() {
    const { t } = useLanguage();
    const socket = useSocket();
    const token = useToken();
    const { userId } = useUser();
    const navigate = useNavigate();

    const [openPanel, setOpenPanel] = useState(null);
    const [sockets, setSockets] = useState([]);
    const [detailCode, setDetailCode] = useState(null);
    const data = useServerPage('admin', openPanel === 'servers', detailCode);
    const { servers, detail: selectedServer } = data;
    const [confirmAction, setConfirmAction] = useState(null);
    const [profileDetails, setProfileDetails] = useState(null);

    const refreshSockets = useCallback(() => {
        socket.emit('adminGetSockets');
    }, [socket]);

    const backToServers = useCallback(() => {
        setDetailCode(null);
        setOpenPanel('servers');
    }, []);

    const closeServersFlow = useCallback(() => {
        setDetailCode(null);
        setOpenPanel(null);
    }, []);

    const openUserProfile = useCallback(async (targetUserId) => {
        if (!targetUserId) {
            return;
        }
        try {
            const response = await fetch(`${config.serverUrl}/user-profile/${encodeURIComponent(targetUserId)}`, {
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            });
            const data = await response.json();
            if (data.success) {
                setProfileDetails(data.user);
            }
        } catch (error) {
            console.error('Error fetching user profile:', error);
        }
    }, [token]);

    useEffect(() => {
        if (openPanel !== 'sockets') {
            return undefined;
        }

        const onSockets = (payload) => setSockets(Array.isArray(payload?.sockets) ? payload.sockets : []);
        socket.on('adminSockets', onSockets);
        refreshSockets();
        const interval = setInterval(refreshSockets, 3000);

        return () => {
            socket.off('adminSockets', onSockets);
            clearInterval(interval);
        };
    }, [socket, openPanel, refreshSockets]);

    const runConfirmedAction = () => {
        if (!confirmAction) {
            return;
        }
        if (confirmAction.type === 'disconnectAll') {
            socket.emit('adminForceDisconnect');
        } else if (confirmAction.type === 'resetPictures') {
            socket.emit('adminForceResetProfilPictures');
        } else if (confirmAction.type === 'disconnectSocket' && confirmAction.socketId) {
            socket.emit('adminDisconnectSocket', { socketId: confirmAction.socketId });
            if (openPanel === 'sockets') {
                setTimeout(refreshSockets, 300);
            }
        } else if (confirmAction.type === 'kick' && selectedServer?.code && confirmAction.playerId) {
            socket.emit('kickPlayer', {
                serverCode: selectedServer.code,
                playerId: confirmAction.playerId,
            });
        } else if (confirmAction.type === 'join' && confirmAction.serverCode) {
            const code = confirmAction.serverCode;
            setConfirmAction(null);
            setDetailCode(null);
            setOpenPanel(null);
            navigate(`/server/${code}`);
            return;
        }
        setConfirmAction(null);
    };

    const confirmMessage = (() => {
        if (!confirmAction) {
            return '';
        }
        if (confirmAction.type === 'disconnectAll') {
            return t('admin.confirmDisconnectAll');
        }
        if (confirmAction.type === 'resetPictures') {
            return t('admin.confirmResetPictures');
        }
        if (confirmAction.type === 'disconnectSocket') {
            if (confirmAction.isSelf) {
                return t('admin.confirmDisconnectSelf');
            }
            return t('admin.confirmDisconnectUser', { name: confirmAction.userName || t('admin.thisSocket') });
        }
        if (confirmAction.type === 'kick') {
            if (confirmAction.isSelf) {
                return t('admin.confirmKickSelf', { name: confirmAction.playerName || t('admin.thisPlayer') });
            }
            return t('admin.confirmKick', { name: confirmAction.playerName || t('admin.thisPlayer') });
        }
        if (confirmAction.type === 'join') {
            return t('admin.confirmJoin', { name: confirmAction.serverName || confirmAction.serverCode });
        }
        return '';
    })();

    const renderServerButton = (server) => (
        <li key={server._id} className="server-list__item">
            <button
                type="button"
                className="server-list__link"
                style={{ width: '100%', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                onClick={() => setDetailCode(server.code)}
            >
                <BlasonServerViewer imageIndex={server.blason?.blason} size="3.25rem" />
                <div className="server-list__info">
                    <span className="server-list__name">{server.name}</span>
                    <span className="server-list__meta">
                        <FaUserGroup aria-hidden="true" />
                        {t('admin.serverMeta', { online: server.onlineCount, players: server.playerCount })}
                    </span>
                    <code className="admin-server-list__code">{server.code}</code>
                </div>
                <FaChevronRight className="server-list__chevron" aria-hidden="true" />
            </button>
        </li>
    );

    const menuItems = [
        { key: 'actions', label: t('admin.menuActions'), Icon: FaShieldHalved },
        { key: 'sockets', label: t('admin.menuSockets'), Icon: FaPlug },
        { key: 'servers', label: t('admin.menuServers'), Icon: FaUserGroup },
    ];

    return (
        <div className="tab-screen salons-view admin-view">
            <div className="salons-panel admin-view__panel">
                <h2 className="salons-panel__title">{t('admin.title')}</h2>
                <div className="admin-menu">
                    {menuItems.map(({ key, label, Icon }) => (
                        <button
                            key={key}
                            type="button"
                            className="admin-menu__item"
                            onClick={() => setOpenPanel(key)}
                        >
                            <Icon aria-hidden="true" />
                            <span>{label}</span>
                            <FaChevronRight aria-hidden="true" />
                        </button>
                    ))}
                </div>
            </div>

            <Modal
                title={t('admin.menuActions')}
                isOpen={openPanel === 'actions'}
                onClose={() => setOpenPanel(null)}
            >
                <div className="modal_content" style={{ alignItems: 'stretch', gap: '0.85rem' }}>
                    <button
                        type="button"
                        className="btn-push btn-push-red"
                        style={{ padding: '0.85rem 1rem', fontSize: '0.95rem', width: '100%' }}
                        onClick={() => setConfirmAction({ type: 'disconnectAll' })}
                    >
                        {t('admin.disconnectAll')}
                    </button>
                    <button
                        type="button"
                        className="btn-push btn-push-red"
                        style={{ padding: '0.85rem 1rem', fontSize: '0.95rem', width: '100%' }}
                        onClick={() => setConfirmAction({ type: 'resetPictures' })}
                    >
                        {t('admin.resetPictures')}
                    </button>
                </div>
            </Modal>

            <Modal
                title={t('admin.socketsTitle', { count: sockets.length })}
                isOpen={openPanel === 'sockets'}
                onClose={() => setOpenPanel(null)}
                maxHeight="min(85dvh, calc(100dvh - 2rem))"
            >
                <div className="modal_content admin-modal-body">
                    {sockets.length === 0 ? (
                        <p className="server-list__empty">{t('admin.noSockets')}</p>
                    ) : (
                        <ul className="admin-socket-list admin-socket-list--modal">
                            {sockets.map((entry) => {
                                const isSelf = entry.userId === userId;
                                return (
                                    <li key={entry.socketId} className="admin-socket-list__item">
                                        <div className="admin-socket-list__identity">
                                            <PlayerAvatar picture={entry.userPicture} />
                                            <div>
                                                <strong>
                                                    {entry.userName || t('admin.unknown')}
                                                    {isSelf ? ` ${t('admin.youSuffix')}` : ''}
                                                </strong>
                                                <span>{entry.userId} · {entry.userRole}</span>
                                                <span>{t('admin.since', { duration: formatConnectedSince(entry.connectedAt, t) })}</span>
                                                {(entry.serverCodes?.length > 0 || entry.observing?.length > 0) && (
                                                    <span>
                                                        {entry.serverCodes?.join(', ')}
                                                        {entry.observing?.length ? ` · ${t('admin.observing', { codes: entry.observing.join(', ') })}` : ''}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="admin-socket-list__actions">
                                            <button
                                                type="button"
                                                className="btn-push btn-push-blue"
                                                style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                                                onClick={() => openUserProfile(entry.userId)}
                                                aria-label={t('admin.viewProfile', { name: entry.userName || entry.userId })}
                                            >
                                                <FaUser aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                className="btn-push"
                                                style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                                                onClick={() => setConfirmAction({
                                                    type: 'disconnectSocket',
                                                    socketId: entry.socketId,
                                                    userName: entry.userName,
                                                    isSelf,
                                                })}
                                            >
                                                {t('admin.disconnectShort')}
                                            </button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </Modal>

            <Modal
                title={t('admin.menuServers')}
                isOpen={openPanel === 'servers' && !detailCode}
                onClose={closeServersFlow}
                maxHeight="min(85dvh, calc(100dvh - 2rem))"
            >
                <div className="modal_content admin-modal-body">
                    <ServerPage data={data}>
                        {servers.length === 0 ? (
                            <p className="server-list__empty">{t('admin.noActiveServers')}</p>
                        ) : (
                            <ul className="server-list admin-server-list">
                                {servers.map(renderServerButton)}
                            </ul>
                        )}
                    </ServerPage>
                </div>
            </Modal>

            <Modal
                title={selectedServer ? selectedServer.name : t('admin.roomTitle')}
                isOpen={Boolean(detailCode)}
                onBack={backToServers}
                onClose={closeServersFlow}
                maxHeight="min(85dvh, calc(100dvh - 2rem))"
            >
                {(data.error || !selectedServer) && <ServerPage data={data} />}
                {!data.error && selectedServer && (
                    <div className="modal_content admin-modal-body" style={{ alignItems: 'stretch' }}>
                        <p style={{ margin: 0 }}>
                            {t('admin.code')} <strong>{selectedServer.code}</strong> · {t('admin.status')} {t(`game.status.${selectedServer.gameStatus}`)}
                        </p>
                        {selectedServer.createdAt && (
                            <p style={{ margin: 0 }}>
                                {t('room.createdAt', formatDateParts(selectedServer.createdAt, t))}
                            </p>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                className="btn-push btn-push-blue"
                                style={{ padding: '0.55rem 1rem', fontSize: '0.9rem', display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}
                                onClick={() => navigate(`/server/${selectedServer.code}?observe=1`)}
                            >
                                <FaEye aria-hidden="true" /> {t('admin.observe')}
                            </button>
                            <button
                                type="button"
                                className="btn-push btn-push-gray"
                                style={{ padding: '0.55rem 1rem', fontSize: '0.9rem' }}
                                onClick={() => setConfirmAction({
                                    type: 'join',
                                    serverCode: selectedServer.code,
                                    serverName: selectedServer.name,
                                })}
                            >
                                {t('home.join')}
                            </button>
                        </div>
                        <ul className="admin-player-list admin-player-list--modal">
                            {(selectedServer.players || []).map((player) => {
                                const isSelf = player.userId === userId;
                                return (
                                    <li key={player.userId || player.userName} className="admin-player-list__item">
                                        <button
                                            type="button"
                                            className="admin-player-list__identity admin-player-list__identity--button"
                                            onClick={() => openUserProfile(player.userId)}
                                        >
                                            <PlayerAvatar picture={player.userPicture} />
                                            <div>
                                                <strong>
                                                    {player.userName}
                                                    {isSelf ? ` ${t('admin.youSuffix')}` : ''}
                                                </strong>
                                                <span>
                                                    {player.role === 'host' ? t('players.roleHost') : t('players.roleUser')} · {player.state === 'online' ? t('players.online') : t('players.offline')}
                                                    {player.state === 'online' ? ` · ${formatConnectedSince(player.connectedAt, t)}` : ''}
                                                </span>
                                                <span>{t('admin.playerStats', { score: player.score ?? 0, wins: player.wins ?? 0 })}</span>
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-push"
                                            style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                                            onClick={() => setConfirmAction({
                                                type: 'kick',
                                                playerId: player.userId,
                                                playerName: player.userName,
                                                isSelf,
                                            })}
                                        >
                                            {t('players.kick')}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}
            </Modal>

            <Modal
                title={t('profile.title')}
                isOpen={Boolean(profileDetails)}
                onClose={() => setProfileDetails(null)}
            >
                {profileDetails && (
                    <div className="modal_content" style={{ alignItems: 'stretch', gap: '1rem' }}>
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                            <PlayerAvatar picture={profileDetails.userPicture} size="5.5rem" />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: 0 }}>
                                <h2 style={{ margin: 0 }}>{profileDetails.userName}</h2>
                                <span>{profileDetails.userRole === 'admin' ? t('players.roleAdmin') : t('players.roleUser')}</span>
                                <span style={{ opacity: 0.75, fontSize: '0.85rem' }}>{profileDetails.userId}</span>
                            </div>
                        </div>
                        {profileDetails.creation && (
                            <p style={{ margin: 0 }}>
                                {t('players.registeredAt', formatDateParts(profileDetails.creation, t))}
                            </p>
                        )}
                    </div>
                )}
            </Modal>

            <Modal
                title={t('common.confirm')}
                isOpen={Boolean(confirmAction)}
                onClose={() => setConfirmAction(null)}
            >
                <div className="modal_content" style={{ gap: '1rem' }}>
                    <p style={{ margin: 0, textAlign: 'center' }}>
                        {confirmMessage}
                    </p>
                    <div style={{ display: 'flex', gap: '0.75rem', width: '100%' }}>
                        <button
                            type="button"
                            className="btn-push btn-push-gray"
                            style={{ flex: 1, padding: '0.75rem' }}
                            onClick={() => setConfirmAction(null)}
                        >
                            {t('common.cancel')}
                        </button>
                        <button
                            type="button"
                            className="btn-push btn-push-red"
                            style={{ flex: 1, padding: '0.75rem' }}
                            onClick={runConfirmedAction}
                        >
                            {t('common.confirm')}
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}

export default AdminView;
