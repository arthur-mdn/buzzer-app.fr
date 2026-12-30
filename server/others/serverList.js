const GameServer = require('../models/GameServer');

const PAGE_SIZE = 25;

function activeServersFilter() {
    return {
        status: { $ne: 'del' },
        'players.state': 'online',
    };
}

async function listServers(filter, requestedPage) {
    const page = typeof requestedPage === 'string' && /^[1-9]\d{0,6}$/.test(requestedPage)
        ? Number(requestedPage) : 1;
    const players = { $ifNull: ['$players', []] };
    const servers = await GameServer.aggregate([
        { $match: { status: { $ne: 'del' }, ...filter } },
        { $sort: { updatedAt: -1, _id: -1 } },
        { $skip: (page - 1) * PAGE_SIZE },
        { $limit: PAGE_SIZE + 1 },
        { $project: {
            code: 1, name: 1, blason: 1, updatedAt: 1, lastActivityAt: 1,
            playerCount: { $size: players },
            onlineCount: { $size: { $filter: {
                input: players, cond: { $eq: ['$$this.state', 'online'] },
            } } },
        } },
    ]);
    return { servers: servers.slice(0, PAGE_SIZE), page, hasMore: servers.length > PAGE_SIZE };
}

module.exports = { listServers, activeServersFilter, PAGE_SIZE };
