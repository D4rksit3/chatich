// Map compartido: userId (string) -> Set<socketId>
// Se exporta para que tanto socket/index.js como pushNotifications.js lo usen
const onlineUsers = new Map();
module.exports = onlineUsers;
