const User = require('../models/User');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function isExpoPushToken(token) {
  return (
    typeof token === 'string' &&
    (token.startsWith('ExponentPushToken[') ||
      token.startsWith('ExpoPushToken['))
  );
}

/**
 * Dispatches push notifications to one or more Expo push tokens via Expo's Push API.
 */
async function sendExpoPush(tokens, { title, body, data = {} }) {
  const validTokens = [...new Set((tokens || []).filter(isExpoPushToken))];
  if (validTokens.length === 0) return { sent: 0 };

  const messages = validTokens.map((to) => ({
    to,
    sound: 'default',
    title,
    body,
    data,
  }));

  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    if (!res.ok) {
      const text = await res.text();
      console.warn('[push] Expo push API non-OK:', res.status, text);
      return { sent: 0 };
    }
    return { sent: validTokens.length };
  } catch (err) {
    console.warn('[push] Expo push failed:', err.message);
    return { sent: 0 };
  }
}

async function sendPushToUser(userId, payload) {
  try {
    const user = await User.findById(userId).select('pushToken isActive');
    if (!user || !user.isActive || !user.pushToken) return { sent: 0 };
    return await sendExpoPush([user.pushToken], payload);
  } catch (err) {
    console.warn('[push] sendPushToUser error:', err.message);
    return { sent: 0 };
  }
}

async function sendPushToAdmins(payload) {
  try {
    const admins = await User.find({
      role: 'admin',
      isActive: true,
      pushToken: { $ne: null },
    }).select('pushToken');

    const tokens = admins.map((a) => a.pushToken).filter(Boolean);
    return await sendExpoPush(tokens, payload);
  } catch (err) {
    console.warn('[push] sendPushToAdmins error:', err.message);
    return { sent: 0 };
  }
}

module.exports = {
  isExpoPushToken,
  sendExpoPush,
  sendPushToUser,
  sendPushToAdmins,
};
