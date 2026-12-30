const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const { generateToken } = require('../others/jwtUtils');
const { listServers, activeServersFilter, PAGE_SIZE } = require('../others/serverList');
const GameServer = require('../models/GameServer');
const User = require('../models/User');
const ScoreEvent = require('../models/ScoreEvent');
const { flushScores, resumeScoreWrites } = require('../others/scoreLog');
const gameSockets = require('../sockets/gameSockets');

function connect(user) {
    const handlers = {};
    const events = {};
    const socket = {
        id: randomUUID(), connected: true,
        handshake: { query: { token: generateToken({ userId: user.userId }) } },
        on(name, callback) { handlers[name] = callback; },
        emit(name, data) { events[name] = data; },
        join() {}, leave() {},
    };
    gameSockets({
        sockets: { sockets: new Map(), adapter: { rooms: new Map() } },
        on(name, callback) { callback(socket); },
        to() { return this; },
        emit() {},
    });
    return async (name, data) => {
        await handlers[name](data);
        assert.equal(events.serverError, undefined);
        return events;
    };
}

describe('activity and server lists', { skip: !process.env.BUZZER_INTEGRATION_DB }, () => {
    const dbName = 'buzzer_activity_' + randomUUID().replaceAll('-', '');
    let host, player, admin;
    const originalSecret = process.env.JWT_SECRET;

    before(async () => {
        process.env.JWT_SECRET = randomUUID();
        await mongoose.connect(process.env.BUZZER_INTEGRATION_DB, { dbName });
        await Promise.all([GameServer.init(), User.init(), ScoreEvent.init()]);
        [host, player, admin] = await User.create([
            { userId: 'host' }, { userId: 'player' }, { userId: 'admin', userRole: 'admin' },
        ]);
    });

    after(async () => {
        if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
    });

    it('pages compact results in stable order without changing old activity dates', async () => {
        const rooms = await GameServer.insertMany(Array.from({ length: PAGE_SIZE + 1 }, (_, index) => ({
            code: 'public-' + index, name: 'Public', hostId: host.userId,
            players: [{ user: host._id, role: 'host' }], options: { isPublic: true },
        })));
        const filter = { 'options.isPublic': true };
        const first = await listServers(filter, '-1');
        const second = await listServers(filter, '2');
        assert.equal(first.page, 1);
        assert.equal(first.servers.length, PAGE_SIZE);
        assert.equal(first.hasMore, true);
        assert.equal(second.servers.length, 1);
        assert.equal(second.hasMore, false);
        assert.equal(second.servers[0].code, rooms[0].code);
        assert.equal(first.servers[0].players, undefined);
        assert.equal(first.servers[0].lastActivityAt, undefined);
        assert.equal((await listServers({ 'players.user': player._id })).servers.length, 0);
        const send = connect(host);
        await send('updateSocketId');
        await send('disconnect');
        const unchanged = await GameServer.findById(rooms[0]._id);
        assert.deepEqual(unchanged.updatedAt, rooms[0].updatedAt);
        assert.equal(unchanged.lastActivityAt, undefined);
    });

    it('counts a lone host or player, excluding deleted rooms, offline members and observers', async () => {
        const room = { serverCode: 'active' };
        await GameServer.create({ code: room.serverCode, name: 'Room', hostId: host.userId });
        await GameServer.create({
            code: 'deleted', name: 'Deleted', hostId: host.userId, status: 'del',
            players: [{ user: host._id, role: 'host', state: 'online' }],
        });
        const observe = connect(admin);
        const play = connect(player);
        const lead = connect(host);
        const check = async count => {
            const overview = (await observe('adminGetOverview')).adminOverview;
            assert.equal(overview.activeServers, count);
            const { servers } = await listServers(activeServersFilter());
            assert.equal(servers.length, count);
            if (count) assert.equal(servers[0].onlineCount, 1);
        };
        await observe('observeServer', room);
        await check(0);
        await lead('joinServer', room);
        await check(1);
        await play('joinServer', room);
        await lead('userLeaving', room);
        await check(1);
        await play('disconnect');
        await check(0);
        await observe('disconnect');
        await lead('disconnect');
        assert.ok((await User.findById(host._id)).lastSeenAt instanceof Date);
        assert.ok((await GameServer.findOne({ code: room.serverCode })).lastActivityAt instanceof Date);
    });

    it('timestamps awards once, including bonuses, actual penalties and wins, across resets', async () => {
        const room = { serverCode: 'score' };
        const answer = { ...room, userId: player.userId };
        const game = await GameServer.create({
            name: 'Score', code: room.serverCode, hostId: host.userId,
            options: { winPoint: 3, deductPointOnWrongAnswer: true },
        });
        const lead = connect(host);
        const play = connect(player);
        await play('joinServer', room);
        async function buzz() {
            await lead('startGame', room);
            await play('buzz', room);
        }
        await buzz();
        await lead('declineAnswer', answer);
        await buzz();
        await Promise.all([lead('acceptAnswerBonus', answer), lead('acceptAnswerBonus', answer)]);
        await buzz();
        await lead('declineAnswer', answer);
        await buzz();
        await lead('acceptAnswer', answer);
        await buzz();
        await lead('acceptAnswer', answer);
        const events = await ScoreEvent.find({ server: game._id }).sort({ _id: 1 }).lean();
        assert.deepEqual(events.map(e => [e.kind, e.delta, e.scoreAfter]), [
            ['bonus', 2, 2], ['penalty', -1, 1], ['answer', 1, 2], ['answer', 1, 3],
        ]);
        const won = await GameServer.findById(game._id);
        assert.equal(won.gameStatus, 'win');
        assert.equal(won.players[0].wins, 1);
        assert.equal(won.pendingScores, undefined);
        assert.ok(events.every(e => e.awardedAt instanceof Date));
        assert.deepEqual(won.players[0].lastScoreAt, events.at(-1).awardedAt);
        assert.deepEqual(won.lastActivityAt, events.at(-1).awardedAt);
        await lead('resetScores', room);
        assert.equal((await GameServer.findById(game._id)).players[0].score, 0);
        assert.equal(await ScoreEvent.countDocuments({ server: game._id }), 4);
        await play('disconnect');
        await lead('disconnect');
    });

    it('recovers pending score writes without duplicates or recency changes', async () => {
        const game = new GameServer({ name: 'Recovery', code: 'recovery', hostId: host.userId });
        game.pendingScores = [{
            user: player._id, server: game._id, kind: 'answer', delta: 1, scoreAfter: 1, awardedAt: new Date(),
        }];
        await game.save();
        await resumeScoreWrites();
        const recovered = await GameServer.findById(game._id).select('+pendingScores');
        assert.equal(recovered.pendingScores.length, 0);
        assert.deepEqual(recovered.updatedAt, game.updatedAt);
        await flushScores(game._id, game.pendingScores.toObject());
        assert.equal(await ScoreEvent.countDocuments({ server: game._id }), 1);
    });
});
