const mongoose = require('mongoose');
const { Schema } = mongoose;

// Keep the event log out of the game document broadcast to clients on every buzz.
const scoreEventSchema = new Schema({
    server: { type: Schema.Types.ObjectId, ref: 'GameServer', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['answer', 'bonus', 'penalty'], required: true },
    delta: { type: Number, required: true },
    scoreAfter: { type: Number, required: true },
    awardedAt: { type: Date, required: true },
});

scoreEventSchema.index({ server: 1, awardedAt: -1 });

module.exports = mongoose.model('ScoreEvent', scoreEventSchema);
