const onlineUsers = require('./onlineUsers');

const webPush = require('web-push');

const VAPID_SUBJECT = 'mailto:admin@ich.edu.pe';
const VAPID_PUBLIC_KEY = 'BC-7L-pjxIvzVY0_mvUo3tRp7mvuTSskBu8Wi1CVXaTNTb15A6CIyHNBcYBiRS4y3B79fgoRlDaL16R14h_1n7E';
const VAPID_PRIVATE_KEY = '-9RuB6h4P4xPreuRf8qTmUkp4NFzNLPGCH5e_oXyM3s';

webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

/**
 * Envía una push notification via Web Push API (navegador)
 */
async function sendWebPush(subscription, title, body, data = {}) {
  try {
    await webPush.sendNotification(subscription, JSON.stringify({
      title,
      body,
      data,
      tag: data.tag || 'chatv3-notification',
    }), {
      TTL: 86400,
      urgency: 'normal',
    });
  } catch (err) {
    if (err.statusCode === 410) {
      console.log('[WebPush] Suscripción expirada, eliminando...');
      return false;
    }
    console.error('[WebPush] Error:', err.message);
  }
  return true;
}

/**
 * Envía una push notification via Expo Push API (iOS/Android)
 */
async function sendExpoPush(token, title, body, data = {}) {
  if (!token || !token.startsWith('ExponentPushToken[')) return;
  
  // Determine channel based on data type
  let channelId = 'chat';
  if (data.type === 'incoming_call') {
    channelId = 'calls';
  } else if (data.isCommunity) {
    channelId = 'communities';
  }
  
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title,
        body,
        data,
        priority: 'high',
        badge: 1,
        channelId,
      }),
    });
    const json = await res.json();
    if (json.data?.status === 'error') {
      console.warn('[Push] Error para token:', token, json.data.message);
    }
  } catch (err) {
    console.error('[Push] Fallo al enviar push:', err.message);
  }
}

/**
 * Envía push a los participantes de una conversación que están OFFLINE.
 * @param {Object} conv - Documento Conversation (con participants populados o no)
 * @param {string} senderId - ID del remitente (no se le envía push a él mismo)
 * @param {string} senderName - Nombre para mostrar en la notificación
 * @param {string} preview - Texto de la notificación (contenido del mensaje)
 */
async function notifyOfflineParticipants(conv, senderId, senderName, preview) {
  try {
    const User = require('../models/User');
    const participantIds = conv.participants
      .map(p => (p.user?._id || p.user).toString())
      .filter(id => id !== senderId.toString());

    const isCommunity = conv.type === 'community';
    const convName = conv.name || (isCommunity ? 'Comunidad' : 'Grupo');
    const notificationTitle = isCommunity ? convName : senderName;
    const notificationBody = isCommunity ? `${senderName}: ${preview}` : preview;

    for (const id of participantIds) {
      const user = await User.findById(id).select('expoPushToken pushSubscription settings');
      if (!user) continue;
      if (user.settings?.notifications === false) continue;

      console.log(`[Push] → usuario ${id} | expoPushToken: ${user.expoPushToken ? user.expoPushToken.slice(0, 30) + '...' : 'ninguno'}`);

      // Enviar a Expo (móvil)
      if (user.expoPushToken) {
        await sendExpoPush(
          user.expoPushToken,
          notificationTitle,
          notificationBody,
          { conversationId: conv._id.toString(), isCommunity }
        );
      }

      // Enviar a Web Push
      if (user.pushSubscription) {
        await sendWebPush(
          user.pushSubscription,
          notificationTitle,
          notificationBody,
          { conversationId: conv._id.toString(), isCommunity, tag: conv._id.toString() }
        );
      }
    }
  } catch (err) {
    console.error('[Push] notifyOfflineParticipants:', err.message);
  }
}

/**
 * Envía push de llamada entrante (prioridad máxima, canal 'calls').
 */
async function sendCallPush(token, callerName, callType, extraData = {}) {
  if (!token || !token.startsWith('ExponentPushToken[')) return;
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title: callerName,
        body: callType === 'video' ? '📹 Videollamada entrante' : '📞 Llamada entrante',
        data: { type: 'incoming_call', callType, ...extraData },
        priority: 'high',
        badge: 1,
        channelId: 'calls',
        ttl: 30,
        actions: [
          { identifier: 'accept_call', title: 'Aceptar' },
          { identifier: 'reject_call', title: 'Rechazar' },
        ],
      }),
    });
    const json = await res.json();
    if (json.data?.status === 'error') {
      console.warn('[Push] Call push error:', token, json.data.message);
    }
  } catch (err) {
    console.error('[Push] Call push failed:', err.message);
  }
}

module.exports = { sendExpoPush, sendWebPush, notifyOfflineParticipants, sendCallPush };
