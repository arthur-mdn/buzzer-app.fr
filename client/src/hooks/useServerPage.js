import { useCallback, useEffect, useRef, useState } from 'react';
import { useSocket } from '../SocketContext.jsx';
import { useToken } from '../TokenContext.jsx';
import config from '../config.js';

const EMPTY = [];

export function useServerPage(scope, enabled = true, detailCode = null) {
    const token = useToken();
    const socket = useSocket();
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(false);
    const request = useRef(null);
    const path = detailCode
        ? `admin/server/${encodeURIComponent(detailCode)}`
        : `${scope}-servers?page=${page}`;
    const current = result?.path === path ? result.data : null;
    const servers = current?.servers ?? EMPTY;
    const codes = servers.map(server => server.code).join('|');

    const refresh = useCallback(() => {
        request.current?.abort();
        request.current = new AbortController();
        const { signal } = request.current;
        setError(false);
        async function load() {
            try {
                const response = await fetch(`${config.serverUrl}/${path}`, {
                    signal, headers: { Authorization: `Bearer ${token}` },
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                if (signal.aborted) return;
                if (!detailCode && !Array.isArray(data?.servers)) {
                    throw new Error('Invalid server list response');
                }
                if (!detailCode && page > 1 && data.servers.length === 0) {
                    setPage(value => value - 1);
                    return;
                }
                setResult({ path, data });
            } catch (reason) {
                if (signal.aborted) return;
                console.error('Error fetching server page:', reason);
                setError(true);
            }
        }
        load();
    }, [token, path, detailCode, page]);

    useEffect(() => {
        if (!enabled) {
            setResult(null);
            setPage(1);
            return;
        }
        refresh();
        return () => request.current?.abort();
    }, [enabled, refresh]);

    useEffect(() => {
        if (!enabled || !socket) return;
        let timer;
        const scheduleRefresh = () => {
            if (timer) return;
            timer = setTimeout(() => {
                timer = null;
                refresh();
            }, 350);
        };
        const watch = () => {
            if (scope === 'admin' || codes) {
                socket.emit('watchServers', { scope, codes: codes ? codes.split('|') : [], detail: detailCode });
            }
        };
        const reconnect = () => {
            watch();
            refresh();
        };
        const event = detailCode ? 'serverDetailChanged' : 'serverListChanged';
        if (socket.connected) watch();
        socket.on(event, scheduleRefresh);
        socket.on('connect', reconnect);
        return () => {
            clearTimeout(timer);
            socket.off(event, scheduleRefresh);
            socket.off('connect', reconnect);
            if (socket.connected) socket.emit('unwatchServers');
        };
    }, [enabled, socket, scope, codes, detailCode, refresh]);

    return {
        servers, page, setPage, hasMore: Boolean(current?.hasMore),
        detail: current?.server, loading: !current && !error, error, refresh,
    };
}
