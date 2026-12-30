const GameServer = require('../models/GameServer');
const ScoreEvent = require('../models/ScoreEvent');

// Idempotent if the process stopped between writing the log and acknowledging it.
async function flushScores(serverId, events) {
    if (!events?.length) return;
    try {
        await ScoreEvent.bulkWrite(events.map(({ _id, ...event }) => ({
            updateOne: {
                filter: { _id },
                update: { $setOnInsert: event },
                upsert: true,
            },
        })));
        await GameServer.updateOne(
            { _id: serverId },
            { $pull: { pendingScores: { _id: { $in: events.map(event => event._id) } } } },
            { timestamps: false }
        );
    } catch (error) {
        console.error('Score log pending, will retry on next answer or restart:', error);
    }
}

async function resumeScoreWrites() {
    const pending = GameServer.find({ 'pendingScores.0': { $exists: true } })
        .select('_id pendingScores').lean().cursor();
    for await (const server of pending) {
        await flushScores(server._id, server.pendingScores);
    }
}

module.exports = { flushScores, resumeScoreWrites };
