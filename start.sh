#!/bin/bash
# Script de inicio de ChatV3

echo "🚀 Iniciando ChatV3..."

# Iniciar MongoDB si no está corriendo en el puerto correcto
if ! mongosh --port 27018 --eval "db.adminCommand({ping: 1})" > /dev/null 2>&1; then
    echo "📦 Iniciando MongoDB en puerto 27018..."
    mkdir -p /var/lib/chatv3-mongodb /var/log/chatv3-mongodb
    mongod --dbpath /var/lib/chatv3-mongodb \
        --logpath /var/log/chatv3-mongodb/mongod.log \
        --port 27018 \
        --bind_ip 127.0.0.1 \
        --fork --logappend
    sleep 2
    echo "✅ MongoDB iniciado"
fi

# Iniciar servidor Node.js
cd /home/ubuntu/chatv3/backend
NODE_ENV=production node server.js
